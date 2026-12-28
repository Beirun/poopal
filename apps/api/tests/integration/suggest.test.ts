// POST /v1/locations: suggesting a toilet, and the limit of 5 waiting for review (US5 scenarios 5, 6, 11, 12, 15;
// FR-038, FR-044 to FR-046, SC-022).
import { afterAll, describe, expect, test } from 'vitest'
import { buildApp } from '../../src/app'
import { sql } from '../../src/db/client'
import { createGeocoder, type GeocodeProvider } from '../../src/services/geocoder'
import { violations } from '../contract/support'
import { bearer, call, signUp } from '../helpers'

const TAG = `suggest-${crypto.randomUUID().slice(0, 6)}`

function provider(name: string | null | 'fail' = `${TAG} Mall Restroom`) {
  const calls: string[] = []
  const impl: GeocodeProvider = {
    search: async () => [],
    reverse: async (lat, lng) => {
      calls.push(`${lat},${lng}`)
      if (name === 'fail') throw new Error('geocoder down')
      return name
    },
  }
  return { impl, calls }
}

const appWith = (p: GeocodeProvider) =>
  buildApp({ geocoder: createGeocoder({ provider: p, minGapMs: 0 }) })

const suggest = (app: ReturnType<typeof buildApp>, token: string | null, body: unknown) =>
  call(app, '/v1/locations', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(token ? bearer(token) : {}) },
    body: JSON.stringify(body),
  })

// A corner of the sea nobody else uses, so these rows never show up in other tests.
const pin = (n = 0) => ({ lat: -50 + n * 0.001, lng: -120 + n * 0.001 })

afterAll(async () => {
  await sql`delete from toilet_location where address_text like ${TAG + '%'} or (ST_Y(geom::geometry) between -51 and -49 and ST_X(geom::geometry) between -121 and -119)`
})

describe('a regular user’s suggestion', () => {
  test('is saved as pending, with the pin as the only required input (FR-044)', async () => {
    const app = appWith(provider().impl)
    const { token, user } = await signUp(app)
    const res = await suggest(app, token, pin())
    expect(res.status).toBe(201)
    const body = await res.json()
    expect(violations('POST', '/v1/locations', 201, body)).toBeNull()
    expect(body).toMatchObject({
      status: 'pending',
      hasBidet: false,
      floorNumber: null,
      nearby: null,
      otherDetails: null,
      photos: [],
      enteredHereCount: 0,
    })
    const [row] =
      await sql`select status, submitted_by, decided_by, decided_at from toilet_location where id = ${body.id}`
    expect(row).toMatchObject({
      status: 'pending',
      submitted_by: user!.id,
      decided_by: null,
      decided_at: null,
    })
  })

  test('starts with its submitter’s own upvote, so it counts 1 (FR-045, FR-052a)', async () => {
    const app = appWith(provider().impl)
    const { token, user } = await signUp(app)
    const body = (await (await suggest(app, token, pin(3))).json()) as { id: string }
    const votes = await sql`select user_id, value from location_vote where location_id = ${body.id}`
    expect(votes).toEqual([{ user_id: user!.id, value: 1 }])
  })

  test('keeps the optional details it was given (data-model.md toilet_location.floor_number, nearby, other_details)', async () => {
    const app = appWith(provider().impl)
    const { token } = await signUp(app)
    const body = await (
      await suggest(app, token, {
        ...pin(1),
        hasBidet: true,
        floorNumber: -2,
        nearby: 'Beside the lift',
        otherDetails: 'Open late',
      })
    ).json()
    expect(body).toMatchObject({
      hasBidet: true,
      floorNumber: -2,
      nearby: 'Beside the lift',
      otherDetails: 'Open late',
    })
  })

  test('needs a signed-in user', async () => {
    const res = await suggest(appWith(provider().impl), null, pin())
    expect(res.status).toBe(401)
    expect(violations('POST', '/v1/locations', 401, await res.json())).toBeNull()
  })

  test('is not on the public map until an admin approves it (scenario 7)', async () => {
    const app = appWith(provider().impl)
    const { token } = await signUp(app)
    const created = await (await suggest(app, token, pin(2))).json()
    const box = `${pin(2).lng - 0.01},${pin(2).lat - 0.01},${pin(2).lng + 0.01},${pin(2).lat + 0.01}`
    const map = (await (await call(app, `/v1/locations?bbox=${box}`)).json()) as {
      items: { id: string }[]
    }
    expect(map.items.map((i) => i.id)).not.toContain(created.id)
  })
})

describe('an admin’s suggestion', () => {
  test('is approved at once, with the admin recorded as the decider (FR-046; toilet_location.decided_by, decided_at)', async () => {
    const app = appWith(provider().impl)
    const { token, user } = await signUp(app)
    await sql`update "user" set role = 'admin' where id = ${user!.id}`
    const res = await suggest(app, token, pin(3))
    expect(res.status).toBe(201)
    const body = await res.json()
    expect(body.status).toBe('approved')
    const [row] =
      await sql`select status, submitted_by, decided_by, decided_at from toilet_location where id = ${body.id}`
    expect(row).toMatchObject({ status: 'approved', submitted_by: user!.id, decided_by: user!.id })
    expect(row!.decided_at).not.toBeNull()
  })

  test('an admin’s toilet, approved at once, has no vote from them (FR-052c)', async () => {
    const app = appWith(provider().impl)
    const a = await signUp(app)
    await sql`update "user" set role = 'admin' where id = ${a.user!.id}`
    const body = (await (await suggest(app, a.token, pin(4))).json()) as { id: string }
    const votes = await sql`select 1 from location_vote where location_id = ${body.id}`
    expect(votes).toHaveLength(0)
  })

  test('is never limited, however many they add (scenario 15)', async () => {
    const app = appWith(provider().impl)
    const { token, user } = await signUp(app)
    await sql`update "user" set role = 'admin' where id = ${user!.id}`
    for (let i = 0; i < 7; i++) expect((await suggest(app, token, pin(10 + i))).status).toBe(201)
  })
})

describe('the limit of 5 waiting for review (FR-038; SC-022)', () => {
  test('the sixth pending suggestion is refused with suggestion_limit_reached, and nothing is saved', async () => {
    const app = appWith(provider().impl)
    const { token, user } = await signUp(app)
    for (let i = 0; i < 5; i++) expect((await suggest(app, token, pin(20 + i))).status).toBe(201)
    const res = await suggest(app, token, pin(30))
    expect(res.status).toBe(409)
    const body = await res.json()
    expect(body.code).toBe('suggestion_limit_reached')
    expect(violations('POST', '/v1/locations', 409, body)).toBeNull()
    const rows =
      await sql`select count(*)::int as n from toilet_location where submitted_by = ${user!.id}`
    expect(rows[0]?.n).toBe(5)
  })

  test('20 requests at once from one user give exactly 5 successes', async () => {
    const app = appWith(provider().impl)
    const { token, user } = await signUp(app)
    const results = await Promise.all(
      Array.from({ length: 20 }, (_, i) => suggest(app, token, pin(40 + i))),
    )
    const statuses = results.map((r) => r.status)
    expect(statuses.filter((s) => s === 201)).toHaveLength(5)
    expect(statuses.filter((s) => s === 409)).toHaveLength(15)
    const rows =
      await sql`select count(*)::int as n from toilet_location where submitted_by = ${user!.id} and status = 'pending'`
    expect(rows[0]?.n).toBe(5)
  })

  test('is per user: a second user is not held back by the first', async () => {
    const app = appWith(provider().impl)
    const [a, b] = [await signUp(app), await signUp(app)]
    await Promise.all(Array.from({ length: 8 }, (_, i) => suggest(app, a.token, pin(70 + i))))
    const res = await suggest(app, b.token, pin(90))
    expect(res.status).toBe(201)
  })

  test('only counts pending ones: a decided suggestion frees a place (scenario 14)', async () => {
    const app = appWith(provider().impl)
    const { token, user } = await signUp(app)
    for (let i = 0; i < 5; i++) await suggest(app, token, pin(100 + i))
    expect((await suggest(app, token, pin(110))).status).toBe(409)
    await sql`update toilet_location set status = 'disapproved', decided_at = now()
      where id = (select id from toilet_location where submitted_by = ${user!.id} order by created_at limit 1)`
    expect((await suggest(app, token, pin(111))).status).toBe(201)
    expect((await suggest(app, token, pin(112))).status).toBe(409)
  })

  test('/v1/me reports the number waiting and the limit', async () => {
    const app = appWith(provider().impl)
    const { token } = await signUp(app)
    await suggest(app, token, pin(120))
    await suggest(app, token, pin(121))
    const me = await (await call(app, '/v1/me', { headers: bearer(token) })).json()
    expect(me.suggestions).toEqual({ pending: 2, limit: 5 })
  })
})

describe('checking the input (data-model.md toilet_location.floor_number, nearby, other_details; photo count)', () => {
  const app = appWith(provider().impl)
  const bad: [string, Record<string, unknown>][] = [
    ['a latitude off the globe', { lat: 91, lng: 0 }],
    ['a longitude off the globe', { lat: 0, lng: 181 }],
    ['a floor above 200', { ...pin(), floorNumber: 201 }],
    ['a floor below -10', { ...pin(), floorNumber: -11 }],
    ['a floor that is not a whole number', { ...pin(), floorNumber: 1.5 }],
    ['a nearby note over 200 characters', { ...pin(), nearby: 'x'.repeat(201) }],
    ['other details over 1000 characters', { ...pin(), otherDetails: 'x'.repeat(1001) }],
    [
      'more than 5 photos',
      { ...pin(), photoIds: Array.from({ length: 6 }, () => crypto.randomUUID()) },
    ],
    ['a photo id that is not an id', { ...pin(), photoIds: ['nope'] }],
    ['no pin at all', {}],
  ]

  test.each(bad)('refuses %s with 422 and the contract error', async (_label, body) => {
    const { token } = await signUp(app)
    const res = await suggest(app, token, body)
    expect(res.status).toBe(422)
    expect(violations('POST', '/v1/locations', 422, await res.json())).toBeNull()
  })

  test('a refused suggestion does not use up one of the five places', async () => {
    const { token, user } = await signUp(app)
    await suggest(app, token, { ...pin(), floorNumber: 999 })
    const rows =
      await sql`select count(*)::int as n from toilet_location where submitted_by = ${user!.id}`
    expect(rows[0]?.n).toBe(0)
  })

  test('accepts the edges of the allowed values', async () => {
    const { token } = await signUp(app)
    expect(
      (await suggest(app, token, { ...pin(130), floorNumber: -10, nearby: 'x'.repeat(200) }))
        .status,
    ).toBe(201)
    expect(
      (await suggest(app, token, { ...pin(131), floorNumber: 200, otherDetails: 'x'.repeat(1000) }))
        .status,
    ).toBe(201)
  })
})

describe('the place name (data-model.md toilet_location.address_text)', () => {
  test('comes from a lookup of the pin', async () => {
    const { impl, calls } = provider(`${TAG} Harbor Restroom`)
    const app = appWith(impl)
    const { token } = await signUp(app)
    const body = await (await suggest(app, token, pin(140))).json()
    expect(body.addressText).toBe(`${TAG} Harbor Restroom`)
    expect(calls).toHaveLength(1)
  })

  test.each([
    ['the lookup finds nothing', null],
    ['the lookup fails', 'fail' as const],
  ])(
    'falls back to the coordinates when %s, and the suggestion still saves',
    async (_label, mode) => {
      const app = appWith(provider(mode).impl)
      const { token } = await signUp(app)
      const body = await (await suggest(app, token, { lat: -50.12345, lng: -120.54321 })).json()
      expect(body.addressText).toBe('-50.12345, -120.54321')
    },
  )

  test('is never empty', async () => {
    const app = appWith(provider('   ').impl)
    const { token } = await signUp(app)
    const body = await (await suggest(app, token, pin(141))).json()
    expect(body.addressText.trim().length).toBeGreaterThan(0)
  })
})
