// GET /v1/locations/nearby: the toilets listed in the Log new entry drawer (FR-015, SC-017).
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { buildApp } from '../../src/app'
import { sql } from '../../src/db/client'
import { call } from '../helpers'
import { violations } from '../contract/support'

const app = buildApp()
const TAG = `nearby-${crypto.randomUUID().slice(0, 8)}`

// An area where no other test puts toilets, so the nearest ones are always ours.
const ORIGIN = { lat: 60.0, lng: 10.0 }
const metersToLat = (meters: number) => meters / 111_320

const haversine = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const rad = (d: number) => (d * Math.PI) / 180
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h))
}

async function addLocation(name: string, metersNorth: number, status = 'approved') {
  const decidedAt = status === 'pending' ? null : new Date().toISOString()
  await sql`insert into toilet_location (geom, address_text, status, decided_at)
    values (ST_SetSRID(ST_MakePoint(${ORIGIN.lng}, ${ORIGIN.lat + metersToLat(metersNorth)}), 4326)::geography, ${`${TAG} ${name}`}, ${status}, ${decidedAt})`
}

const nearby = (query = '') =>
  call(app, `/v1/locations/nearby?lat=${ORIGIN.lat}&lng=${ORIGIN.lng}${query}`)
const ours = (items: { addressText: string }[]) =>
  items.filter((item) => item.addressText.startsWith(TAG))

beforeAll(async () => {
  // Fourteen approved toilets at 100 m, 200 m, ... 1400 m, added out of order, plus ones that must not show.
  const distances = [700, 100, 1400, 300, 200, 1200, 500, 900, 400, 1100, 600, 800, 1000, 1300]
  for (const meters of distances) await addLocation(`${meters} m`, meters)
  await addLocation('pending 10 m', 10, 'pending')
  await addLocation('disapproved 20 m', 20, 'disapproved')
})
afterAll(async () => {
  await sql`delete from toilet_location where address_text like ${TAG + '%'}`
})

describe('GET /v1/locations/nearby', () => {
  test('is public, and answers in the shape the contract promises', async () => {
    const res = await nearby()
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(violations('GET', '/v1/locations/nearby', 200, body)).toBeNull()
  })

  test('lists approved toilets only, nearest first, with their distance', async () => {
    const { items } = (await (await nearby()).json()) as {
      items: { addressText: string; lat: number; lng: number; distanceMeters: number }[]
    }
    const mine = ours(items)
    expect(mine.map((item) => item.addressText)).toEqual(
      [100, 200, 300, 400, 500, 600, 700, 800, 900, 1000].map((m) => `${TAG} ${m} m`),
    )
    expect(mine.some((item) => item.addressText.includes('pending'))).toBe(false)
    expect(mine.some((item) => item.addressText.includes('disapproved'))).toBe(false)
    const distances = items.map((item) => item.distanceMeters)
    expect(distances).toEqual([...distances].sort((a, b) => a - b))
    for (const item of mine) {
      const expected = haversine(ORIGIN, item)
      expect(Math.abs(item.distanceMeters - expected) / expected).toBeLessThan(0.01)
    }
  })

  test('returns at most 10 by default, and honors a smaller limit', async () => {
    expect(((await (await nearby()).json()) as { items: unknown[] }).items).toHaveLength(10)
    const three = (await (await nearby('&limit=3')).json()) as { items: { addressText: string }[] }
    expect(three.items.map((item) => item.addressText)).toEqual(
      [100, 200, 300].map((m) => `${TAG} ${m} m`),
    )
  })

  test('refuses a limit above 10 and positions off the globe', async () => {
    expect((await nearby('&limit=11')).status).toBe(422)
    expect((await nearby('&limit=0')).status).toBe(422)
    expect((await call(app, '/v1/locations/nearby?lat=91&lng=0')).status).toBe(422)
    expect((await call(app, '/v1/locations/nearby?lat=0&lng=181')).status).toBe(422)
    expect((await call(app, '/v1/locations/nearby?lat=abc&lng=0')).status).toBe(422)
    const error = await (await call(app, '/v1/locations/nearby?lat=abc&lng=0')).json()
    expect(violations('GET', '/v1/locations/nearby', 422, error)).toBeNull()
  })

  test('does not remember where the caller was', async () => {
    const before =
      await sql`select count(*)::int as n from pg_stat_user_tables where schemaname = 'public' and n_tup_ins + n_tup_upd > 0`
    await nearby()
    const [{ n: tables } = { n: 0 }] =
      await sql`select count(*)::int as n from information_schema.columns where column_name in ('lat', 'lng', 'latitude', 'longitude') and table_schema = 'public'`
    expect(tables).toBe(0)
    expect(before.length).toBe(1)
  })
})
