// GET /v1/locations/{id}: what the details drawer shows (US4 scenarios 3, 4, 5 to 8, and 11).
import { PutObjectCommand } from '@aws-sdk/client-s3'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { buildApp } from '../../src/app'
import { sql } from '../../src/db/client'
import { photoStorage } from '../../src/services/storage'
import { violations } from '../contract/support'
import { bearer, call, signUp } from '../helpers'

const app = buildApp()
const TAG = `details-${crypto.randomUUID().slice(0, 8)}`

type Details = {
  id: string
  status: string
  addressText: string
  hasBidet: boolean
  floorNumber: number | null
  nearby: string | null
  otherDetails: string | null
  photos: { id: string; url: string }[]
  enteredHereCount: number
  viewerHasEntered: boolean
  createdAt: string
}

const get = (id: string, token?: string | null) =>
  call(app, `/v1/locations/${id}`, { headers: token ? bearer(token) : {} })
const details = async (id: string, token?: string | null) =>
  (await (await get(id, token)).json()) as Details

type Extra = {
  hasBidet?: boolean
  floor?: number | null
  nearby?: string | null
  other?: string | null
}

/** An explicit null means "none", so defaults apply only to keys that are left out. */
const pick = <K extends keyof Extra>(
  extra: Extra,
  key: K,
  fallback: NonNullable<Extra[K]>,
): Extra[K] => (key in extra ? extra[key] : fallback)

async function location(status: string, submittedBy: string | null = null, extra: Extra = {}) {
  const decidedAt = status === 'pending' ? null : new Date().toISOString()
  const [row] = await sql`insert into toilet_location
      (geom, address_text, has_bidet, floor_number, nearby, other_details, status, decided_at, submitted_by)
    values (ST_SetSRID(ST_MakePoint(-150.5, -30.5), 4326)::geography, ${`${TAG} ${status}`},
      ${pick(extra, 'hasBidet', true) ?? false}, ${pick(extra, 'floor', 3) ?? null}, ${pick(extra, 'nearby', 'Next to the lift') ?? null},
      ${pick(extra, 'other', 'Key at the desk') ?? null}, ${status}, ${decidedAt}, ${submittedBy})
    returning id`
  return row!.id as string
}

const entry = (userId: string, locationId: string, deleted = false) =>
  sql`insert into poop_entry (id, user_id, logged_at, place_kind, location_id, deleted_at)
    values (${crypto.randomUUID()}, ${userId}, now(), 'location', ${locationId}, ${deleted ? new Date().toISOString() : null})`

afterAll(async () => {
  // Entries point at locations, so they go first.
  await sql`delete from poop_entry where location_id in (select id from toilet_location where address_text like ${TAG + '%'})`
  await sql`delete from toilet_location where address_text like ${TAG + '%'}`
})

describe('who may see a location', () => {
  let approved = ''
  let pending = ''
  let disapproved = ''
  const owner = { token: null as string | null, id: '' }
  const admin = { token: null as string | null }
  const stranger = { token: null as string | null }

  beforeAll(async () => {
    const o = await signUp(app)
    owner.token = o.token
    owner.id = o.user!.id
    const a = await signUp(app)
    admin.token = a.token
    await sql`update "user" set role = 'admin' where id = ${a.user!.id}`
    stranger.token = (await signUp(app)).token
    approved = await location('approved', owner.id)
    pending = await location('pending', owner.id)
    disapproved = await location('disapproved', owner.id)
  })

  test('an approved location is public and answers in the shape of the contract', async () => {
    const res = await get(approved)
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(violations('GET', `/v1/locations/${approved}`, 200, body)).toBeNull()
    expect(body).toMatchObject({ id: approved, status: 'approved' })
  })

  test('shows the bidet, floor, nearby note, and other details (scenario 3; FR-023)', async () => {
    const body = await details(approved)
    expect(body).toMatchObject({
      hasBidet: true,
      floorNumber: 3,
      nearby: 'Next to the lift',
      otherDetails: 'Key at the desk',
    })
    expect(body.addressText).toContain(TAG)
  })

  test('a location with none of the optional details answers with nulls', async () => {
    const bare = await details(
      await location('approved', null, { hasBidet: false, floor: null, nearby: null, other: null }),
    )
    expect(bare).toMatchObject({
      hasBidet: false,
      floorNumber: null,
      nearby: null,
      otherDetails: null,
      photos: [],
    })
  })

  test.each([['pending'], ['disapproved']])(
    'a %s location is hidden from signed-out callers (404)',
    async (status) => {
      const id = status === 'pending' ? pending : disapproved
      expect((await get(id)).status).toBe(404)
      const error = await (await get(id)).json()
      expect(violations('GET', `/v1/locations/${id}`, 404, error)).toBeNull()
    },
  )

  test('a pending suggestion is open to any signed-in user, so they can vote on it (FR-049)', async () => {
    expect((await details(pending, stranger.token)).status).toBe('pending')
  })

  test('someone else’s disapproved suggestion stays hidden from a signed-in stranger (404)', async () => {
    expect((await get(disapproved, stranger.token)).status).toBe(404)
  })

  test.each([['pending'], ['disapproved']])(
    'a %s location is visible to its submitter and to admins (scenario 11)',
    async (status) => {
      const id = status === 'pending' ? pending : disapproved
      expect((await details(id, owner.token)).status).toBe(status)
      expect((await details(id, admin.token)).status).toBe(status)
    },
  )

  test('an unknown id is 404 and a malformed id is 422', async () => {
    expect((await get(crypto.randomUUID())).status).toBe(404)
    expect((await get('not-a-uuid')).status).toBe(422)
  })
})

describe('"N have entered here" (scenario 4; data-model.md poop_entry.location_id, poop_entry.deleted_at)', () => {
  test('counts different users, however many entries each has', async () => {
    const id = await location('approved')
    const [a, b, c] = [await signUp(app), await signUp(app), await signUp(app)]
    await entry(a.user!.id, id)
    await entry(a.user!.id, id)
    await entry(a.user!.id, id)
    await entry(b.user!.id, id)
    expect((await details(id)).enteredHereCount).toBe(2)
    await entry(c.user!.id, id)
    expect((await details(id)).enteredHereCount).toBe(3)
  })

  test('leaves out deleted entries, and a user whose only entries were deleted stops counting', async () => {
    const id = await location('approved')
    const [a, b] = [await signUp(app), await signUp(app)]
    await entry(a.user!.id, id, true)
    await entry(b.user!.id, id)
    await entry(b.user!.id, id, true)
    expect((await details(id)).enteredHereCount).toBe(1)
  })

  test('is zero for a toilet nobody has entered', async () => {
    expect((await details(await location('approved'))).enteredHereCount).toBe(0)
  })
})

describe('viewerHasEntered (scenarios 5, 6; FR-035)', () => {
  test('is false for a signed-out caller', async () => {
    const id = await location('approved')
    const someone = await signUp(app)
    await entry(someone.user!.id, id)
    expect((await details(id)).viewerHasEntered).toBe(false)
  })

  test('is true for a signed-in user with a live entry here, and false for one without', async () => {
    const id = await location('approved')
    const visitor = await signUp(app)
    const other = await signUp(app)
    await entry(visitor.user!.id, id)
    expect((await details(id, visitor.token)).viewerHasEntered).toBe(true)
    expect((await details(id, other.token)).viewerHasEntered).toBe(false)
  })

  test('turns false again once the user’s only entry is deleted (scenario 8)', async () => {
    const id = await location('approved')
    const visitor = await signUp(app)
    await entry(visitor.user!.id, id, true)
    expect((await details(id, visitor.token)).viewerHasEntered).toBe(false)
  })

  test('is always false for an admin, who has no personal tracking', async () => {
    const id = await location('approved')
    const admin = await signUp(app)
    await sql`update "user" set role = 'admin' where id = ${admin.user!.id}`
    await entry(admin.user!.id, id)
    expect((await details(id, admin.token)).viewerHasEntered).toBe(false)
  })
})

describe('photos (data-model.md photo.position, photo.storage_key)', () => {
  test('lists at most 5, in order, each with a presigned URL that returns the image', async () => {
    const id = await location('approved')
    const bytes = new Uint8Array(64).fill(9)
    const keys: string[] = []
    for (let position = 0; position < 5; position++) {
      const key = `photos/${TAG}-${position}.jpg`
      keys.push(key)
      await photoStorage().client.send(
        new PutObjectCommand({
          Bucket: photoStorage().bucket,
          Key: key,
          Body: bytes,
          ContentType: 'image/jpeg',
        }),
      )
      await sql`insert into photo (location_id, storage_key, content_type, size_bytes, position)
        values (${id}, ${key}, 'image/jpeg', ${bytes.length}, ${position})`
    }
    const body = await details(id)
    expect(body.photos).toHaveLength(5)
    const fetched = await fetch(body.photos[0]!.url)
    expect(fetched.status).toBe(200)
    expect(new Uint8Array(await fetched.arrayBuffer())).toEqual(bytes)
    expect(violations('GET', `/v1/locations/${id}`, 200, body)).toBeNull()
    for (const [index, photo] of body.photos.entries())
      expect(photo.url).toContain(`${TAG}-${index}.jpg`)
  })

  test('the URLs use the public storage address and expire after an hour', async () => {
    const id = await location('approved')
    await sql`insert into photo (location_id, storage_key, content_type, size_bytes, position)
      values (${id}, ${`photos/${TAG}-ttl.jpg`}, 'image/jpeg', 10, 0)`
    const url = new URL((await details(id)).photos[0]!.url)
    expect(url.origin).toBe(new URL(photoStorage().publicEndpoint).origin)
    expect(url.searchParams.get('X-Amz-Expires')).toBe('3600')
  })

  test('the bucket stays private: the bare object address is refused', async () => {
    const id = await location('approved')
    await sql`insert into photo (location_id, storage_key, content_type, size_bytes, position)
      values (${id}, ${`photos/${TAG}-private.jpg`}, 'image/jpeg', 10, 0)`
    const url = new URL((await details(id)).photos[0]!.url)
    const bare = await fetch(`${url.origin}${url.pathname}`)
    expect(bare.status).toBeGreaterThanOrEqual(400)
  })
})
