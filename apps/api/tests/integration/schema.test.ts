// Constraints from data-model.md, enforced by the database itself.
import { describe, expect, test } from 'vitest'
import { sql } from '../../src/db/client'
import { rand } from '../helpers'

/** The SQLSTATE of a failed statement, or null when it succeeded. */
async function code(run: () => PromiseLike<unknown>): Promise<string | null> {
  try {
    await run()
    return null
  } catch (error) {
    return (error as { code?: string }).code ?? 'unknown'
  }
}

const CHECK = '23514'
const UNIQUE = '23505'
const NOT_NULL = '23502'

async function makeUser() {
  const id = `u-${rand()}-${rand()}`
  await sql`insert into "user" (id, name, email, email_verified, created_at, updated_at)
    values (${id}, 'Test', ${id + '@poopal.test'}, false, now(), now())`
  return id
}

async function makeLocation(
  overrides: {
    status?: string
    decidedAt?: string | null
    floor?: number | null
    address?: string
    submittedBy?: string | null
  } = {},
) {
  const status = overrides.status ?? 'pending'
  const decidedAt =
    overrides.decidedAt === undefined
      ? status === 'pending'
        ? null
        : new Date().toISOString()
      : overrides.decidedAt
  const [row] =
    await sql`insert into toilet_location (geom, address_text, status, decided_at, floor_number, submitted_by)
    values (ST_SetSRID(ST_MakePoint(121, 14.6), 4326)::geography, ${overrides.address ?? 'Somewhere'}, ${status}, ${decidedAt}, ${overrides.floor ?? null}, ${overrides.submittedBy ?? null})
    returning id`
  return row!.id as string
}

describe('toilet_location', () => {
  test('toilet_location.decided_at is null exactly when toilet_location.status is pending', async () => {
    expect(await code(() => makeLocation({ status: 'pending' }))).toBeNull()
    expect(await code(() => makeLocation({ status: 'approved' }))).toBeNull()
    expect(await code(() => makeLocation({ status: 'disapproved' }))).toBeNull()
    expect(
      await code(() => makeLocation({ status: 'pending', decidedAt: new Date().toISOString() })),
    ).toBe(CHECK)
    expect(await code(() => makeLocation({ status: 'approved', decidedAt: null }))).toBe(CHECK)
  })

  test('toilet_location.status only takes the three known values', async () => {
    expect(await code(() => makeLocation({ status: 'rejected', decidedAt: null }))).toBe(CHECK)
  })

  test('toilet_location.floor_number stays between -10 and 200', async () => {
    expect(await code(() => makeLocation({ floor: -10 }))).toBeNull()
    expect(await code(() => makeLocation({ floor: 200 }))).toBeNull()
    expect(await code(() => makeLocation({ floor: -11 }))).toBe(CHECK)
    expect(await code(() => makeLocation({ floor: 201 }))).toBe(CHECK)
  })

  test('toilet_location.address_text is never empty', async () => {
    expect(await code(() => makeLocation({ address: '   ' }))).toBe(CHECK)
  })

  test('toilet_location.geom is required', async () => {
    expect(await code(() => sql`insert into toilet_location (address_text) values ('x')`)).toBe(
      NOT_NULL,
    )
  })

  test('deleting the submitter keeps the location with no name (toilet_location.submitted_by)', async () => {
    const userId = await makeUser()
    const locationId = await makeLocation({ submittedBy: userId })
    await sql`delete from "user" where id = ${userId}`
    const [row] = await sql`select submitted_by from toilet_location where id = ${locationId}`
    expect(row?.submitted_by).toBeNull()
  })
})

describe('photo', () => {
  const photo = (
    locationId: string | null,
    position: number,
    extra: { size?: number; type?: string; key?: string } = {},
  ) =>
    sql`insert into photo (location_id, storage_key, content_type, size_bytes, position)
      values (${locationId}, ${extra.key ?? `k-${rand()}-${rand()}`}, ${extra.type ?? 'image/jpeg'}, ${extra.size ?? 1000}, ${position})`

  test('photo.position is 0 through 4 and unique per location, so a location holds at most 5', async () => {
    const locationId = await makeLocation()
    for (let position = 0; position < 5; position++)
      expect(await code(() => photo(locationId, position))).toBeNull()
    expect(await code(() => photo(locationId, 5))).toBe(CHECK)
    expect(await code(() => photo(locationId, 0))).toBe(UNIQUE)
  })

  test('photo.size_bytes is positive and at most 5 MB', async () => {
    expect(await code(() => photo(null, 0, { size: 5 * 1024 * 1024 }))).toBeNull()
    expect(await code(() => photo(null, 0, { size: 5 * 1024 * 1024 + 1 }))).toBe(CHECK)
    expect(await code(() => photo(null, 0, { size: 0 }))).toBe(CHECK)
  })

  test('photo.content_type is JPEG, PNG, or WebP', async () => {
    for (const type of ['image/jpeg', 'image/png', 'image/webp'])
      expect(await code(() => photo(null, 0, { type }))).toBeNull()
    expect(await code(() => photo(null, 0, { type: 'image/gif' }))).toBe(CHECK)
  })

  test('photo.storage_key is unique', async () => {
    const key = `dup-${rand()}-${rand()}`
    expect(await code(() => photo(null, 0, { key }))).toBeNull()
    expect(await code(() => photo(null, 0, { key }))).toBe(UNIQUE)
  })
})

describe('poop_entry', () => {
  const entry = (
    userId: string,
    placeKind: string,
    locationId: string | null,
    id = crypto.randomUUID(),
  ) =>
    sql`insert into poop_entry (id, user_id, logged_at, place_kind, location_id)
      values (${id}, ${userId}, now(), ${placeKind}, ${locationId})`

  test('poop_entry.location_id is required exactly when poop_entry.place_kind is location', async () => {
    const userId = await makeUser()
    const locationId = await makeLocation({ status: 'approved' })
    expect(await code(() => entry(userId, 'home', null))).toBeNull()
    expect(await code(() => entry(userId, 'unpinned', null))).toBeNull()
    expect(await code(() => entry(userId, 'location', locationId))).toBeNull()
    expect(await code(() => entry(userId, 'location', null))).toBe(CHECK)
    expect(await code(() => entry(userId, 'home', locationId))).toBe(CHECK)
    expect(await code(() => entry(userId, 'office', null))).toBe(CHECK)
  })

  test('poop_entry.id is the primary key', async () => {
    const userId = await makeUser()
    const id = crypto.randomUUID()
    expect(await code(() => entry(userId, 'home', null, id))).toBeNull()
    expect(await code(() => entry(userId, 'home', null, id))).toBe(UNIQUE)
  })

  test('poop_entry.change_seq grows with every insert', async () => {
    const userId = await makeUser()
    await entry(userId, 'home', null)
    await entry(userId, 'home', null)
    const rows =
      await sql`select change_seq from poop_entry where user_id = ${userId} order by change_seq`
    expect(Number(rows[1]!.change_seq)).toBeGreaterThan(Number(rows[0]!.change_seq))
  })

  test('deleting the user removes their entries (poop_entry.user_id)', async () => {
    const userId = await makeUser()
    await entry(userId, 'home', null)
    await sql`delete from "user" where id = ${userId}`
    expect((await sql`select 1 from poop_entry where user_id = ${userId}`).length).toBe(0)
  })
})

describe('activity_record', () => {
  test('there is one row per user per day (activity_record.user_id, activity_record.day)', async () => {
    const userId = await makeUser()
    const add = () =>
      sql`insert into activity_record (user_id, day) values (${userId}, '2026-12-24')`
    expect(await code(add)).toBeNull()
    expect(await code(add)).toBe(UNIQUE)
  })

  test('deleting the user removes their activity', async () => {
    const userId = await makeUser()
    await sql`insert into activity_record (user_id, day) values (${userId}, '2026-12-24')`
    await sql`delete from "user" where id = ${userId}`
    expect((await sql`select 1 from activity_record where user_id = ${userId}`).length).toBe(0)
  })
})
