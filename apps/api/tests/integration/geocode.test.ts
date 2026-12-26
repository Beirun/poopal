// GET /v1/geocode: place search for the map's search bar, with a provider we control (US4 scenario 9).
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { buildApp } from '../../src/app'
import { sql } from '../../src/db/client'
import { fixedClock } from '../../src/lib/clock'
import { createGeocoder, type GeocodeProvider, type Place } from '../../src/services/geocoder'
import { violations } from '../contract/support'
import { call } from '../helpers'

const TAG = `geo${crypto.randomUUID().slice(0, 6)}`

function fakeProvider(
  results: Place[] = [{ name: 'Rizal Park, Manila', lat: 14.58, lng: 120.98 }],
) {
  const calls: { query: string; at: number }[] = []
  let failNext = false
  const provider: GeocodeProvider = {
    async search(query) {
      calls.push({ query, at: Date.now() })
      if (failNext) {
        failNext = false
        throw new Error('provider down')
      }
      return results
    },
    async reverse(lat, lng) {
      calls.push({ query: `reverse ${lat},${lng}`, at: Date.now() })
      return `Near ${lat.toFixed(3)}, ${lng.toFixed(3)}`
    },
  }
  return { provider, calls, failOnce: () => (failNext = true) }
}

const now = () => new Date('2026-12-24T10:00:00Z')

describe('the geocoder service', () => {
  test('asks the provider for a place and returns what it found', async () => {
    const { provider, calls } = fakeProvider()
    const geocoder = createGeocoder({ provider, minGapMs: 0, clock: { now } })
    expect(await geocoder.search('rizal park')).toEqual([
      { name: 'Rizal Park, Manila', lat: 14.58, lng: 120.98 },
    ])
    expect(calls).toHaveLength(1)
  })

  test('answers a repeated query from the cache (Nominatim requires caching)', async () => {
    const { provider, calls } = fakeProvider()
    const geocoder = createGeocoder({ provider, minGapMs: 0, clock: { now } })
    await geocoder.search('Rizal Park')
    await geocoder.search('  rizal   park ')
    await geocoder.search('RIZAL PARK')
    expect(calls).toHaveLength(1)
  })

  test('forgets a cached answer after a day', async () => {
    const { provider, calls } = fakeProvider()
    const clock = fixedClock(now())
    const geocoder = createGeocoder({ provider, minGapMs: 0, clock })
    await geocoder.search('rizal park')
    clock.advance(23 * 3_600_000)
    await geocoder.search('rizal park')
    expect(calls).toHaveLength(1)
    clock.advance(2 * 3_600_000)
    await geocoder.search('rizal park')
    expect(calls).toHaveLength(2)
  })

  test('waits between provider calls so it never goes above one per second', async () => {
    const { provider, calls } = fakeProvider()
    const geocoder = createGeocoder({ provider, minGapMs: 100, clock: { now } })
    await Promise.all([geocoder.search('one'), geocoder.search('two'), geocoder.search('three')])
    expect(calls).toHaveLength(3)
    const gaps = calls.slice(1).map((call, i) => call.at - calls[i]!.at)
    for (const gap of gaps) expect(gap).toBeGreaterThanOrEqual(95)
  })

  test('two requests for the same new query make one provider call', async () => {
    const { provider, calls } = fakeProvider()
    const geocoder = createGeocoder({ provider, minGapMs: 0, clock: { now } })
    await Promise.all([
      geocoder.search('plaza'),
      geocoder.search('Plaza'),
      geocoder.search('plaza '),
    ])
    expect(calls).toHaveLength(1)
  })

  test('a provider failure is an error for the caller and is not cached', async () => {
    const { provider, calls, failOnce } = fakeProvider()
    const geocoder = createGeocoder({ provider, minGapMs: 0, clock: { now } })
    failOnce()
    await expect(geocoder.search('rizal park')).rejects.toThrow()
    expect(await geocoder.search('rizal park')).toHaveLength(1)
    expect(calls).toHaveLength(2)
  })

  test('turns a pin into a place name, and falls back to the coordinates', async () => {
    const { provider } = fakeProvider()
    const geocoder = createGeocoder({ provider, minGapMs: 0, clock: { now } })
    expect(await geocoder.nameFor(14.5995, 120.9842)).toBe('Near 14.600, 120.984')
    const broken: GeocodeProvider = {
      search: async () => [],
      reverse: async () => Promise.reject(new Error('down')),
    }
    const fallback = createGeocoder({ provider: broken, minGapMs: 0, clock: { now } })
    expect(await fallback.nameFor(14.5995, 120.9842)).toBe('14.59950, 120.98420')
    const empty: GeocodeProvider = { search: async () => [], reverse: async () => null }
    expect(
      await createGeocoder({ provider: empty, minGapMs: 0, clock: { now } }).nameFor(1, 2),
    ).toBe('1.00000, 2.00000')
  })
})

describe('GET /v1/geocode', () => {
  beforeAll(async () => {
    await sql`insert into toilet_location (geom, address_text, status, decided_at)
      values (ST_SetSRID(ST_MakePoint(-120.5, 45.5), 4326)::geography, ${`${TAG} Harbor Square Restroom`}, 'approved', now()),
             (ST_SetSRID(ST_MakePoint(-120.6, 45.6), 4326)::geography, ${`${TAG} Harbor Pending Restroom`}, 'pending', null)`
  })
  afterAll(async () => {
    await sql`delete from toilet_location where address_text like ${TAG + '%'}`
  })

  const appWith = (provider: GeocodeProvider) =>
    buildApp({ geocoder: createGeocoder({ provider, minGapMs: 0, clock: { now } }) })

  test('is public and answers places and saved toilets in the shape of the contract', async () => {
    const app = appWith(fakeProvider().provider)
    const res = await call(app, `/v1/geocode?q=${encodeURIComponent(TAG + ' harbor')}`)
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(violations('GET', '/v1/geocode', 200, body)).toBeNull()
    expect(body.places).toEqual([{ name: 'Rizal Park, Manila', lat: 14.58, lng: 120.98 }])
  })

  test('passes on the area a place covers, in the shape of the contract (FR-036, T193)', async () => {
    const cebu = {
      name: 'Cebu City, Cebu, Philippines',
      lat: 10.3,
      lng: 123.9,
      bounds: { south: 10.25, north: 10.5, west: 123.75, east: 123.95 },
    }
    const app = appWith(fakeProvider([cebu]).provider)
    const res = await call(app, `/v1/geocode?q=${encodeURIComponent(TAG + ' cebu')}`)
    const body = await res.json()
    expect(violations('GET', '/v1/geocode', 200, body)).toBeNull()
    expect(body.places).toEqual([cebu])
  })

  test('the API describes the area in its own OpenAPI document', async () => {
    const doc = await (await call(buildApp(), '/openapi.json')).json()
    const schema = doc.paths['/v1/geocode'].get.responses['200'].content['application/json'].schema
    const place = schema.properties.places.items
    expect(place.properties.bounds.properties).toMatchObject({
      south: { type: 'number' },
      west: { type: 'number' },
      north: { type: 'number' },
      east: { type: 'number' },
    })
  })

  test('finds approved toilets by their text, even with a misspelling, and never pending ones', async () => {
    const app = appWith(fakeProvider([]).provider)
    for (const q of [`${TAG} Harbor Square`, `${TAG} harbour sqare restroom`]) {
      const body = (await (await call(app, `/v1/geocode?q=${encodeURIComponent(q)}`)).json()) as {
        locations: { addressText: string }[]
      }
      // The seeded "Harbor Square Parking" toilet may also match a fuzzy search, depending on the random tag,
      // so look only at this test's own rows.
      expect(
        body.locations.map((l) => l.addressText).filter((text) => text.startsWith(TAG)),
        q,
      ).toEqual([`${TAG} Harbor Square Restroom`])
    }
  })

  test('still answers with saved toilets when the provider is down, so search degrades instead of failing', async () => {
    const { provider, failOnce } = fakeProvider()
    failOnce()
    const res = await call(
      appWith(provider),
      `/v1/geocode?q=${encodeURIComponent(TAG + ' Harbor Square')}`,
    )
    expect(res.status).toBe(200)
    const body = (await res.json()) as { places: unknown[]; locations: { addressText: string }[] }
    expect(body.places).toEqual([])
    expect(body.locations.filter((l) => l.addressText.startsWith(TAG))).toHaveLength(1)
  })

  test('is 503 search_unavailable when the provider is down and nothing saved matches', async () => {
    const { provider, failOnce } = fakeProvider()
    failOnce()
    const res = await call(
      appWith(provider),
      `/v1/geocode?q=${encodeURIComponent('zzzz nothing like it')}`,
    )
    expect(res.status).toBe(503)
    const body = await res.json()
    expect(body.code).toBe('search_unavailable')
    expect(violations('GET', '/v1/geocode', 503, body)).toBeNull()
  })

  test('refuses a search that is too short or too long', async () => {
    const app = appWith(fakeProvider().provider)
    for (const q of ['', 'a', 'x'.repeat(201)]) {
      expect(
        (await call(app, `/v1/geocode?q=${encodeURIComponent(q)}`)).status,
        q.length.toString(),
      ).toBe(422)
    }
    expect((await call(app, '/v1/geocode')).status).toBe(422)
  })

  test('says so when nothing matches, with empty lists and not an error', async () => {
    const app = appWith(fakeProvider([]).provider)
    const body = await (
      await call(app, `/v1/geocode?q=${encodeURIComponent('qqqq nothing')}`)
    ).json()
    expect(body).toEqual({ places: [], locations: [] })
  })
})
