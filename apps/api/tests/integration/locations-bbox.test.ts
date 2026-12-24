// GET /v1/locations?bbox=: approved toilets inside the map area (US4 scenarios 1, 10, 11; FR-031).
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { buildApp } from '../../src/app'
import { sql } from '../../src/db/client'
import { violations } from '../contract/support'
import { call } from '../helpers'

const app = buildApp()
const TAG = `bbox-${crypto.randomUUID().slice(0, 8)}`

// An area nobody else uses, in the Pacific, so the box holds only our rows.
const lng = (offset: number) => -170 + offset
const lat = (offset: number) => -40 + offset

async function add(name: string, x: number, y: number, status = 'approved') {
  const decidedAt = status === 'pending' ? null : new Date().toISOString()
  const [row] = await sql`insert into toilet_location (geom, address_text, status, decided_at)
    values (ST_SetSRID(ST_MakePoint(${lng(x)}, ${lat(y)}), 4326)::geography, ${`${TAG} ${name}`}, ${status}, ${decidedAt})
    returning id`
  return row!.id as string
}

const bbox = (minX: number, minY: number, maxX: number, maxY: number) =>
  `${lng(minX)},${lat(minY)},${lng(maxX)},${lat(maxY)}`
const get = (box: string) => call(app, `/v1/locations?bbox=${box}`)
const names = (body: { items: { addressText: string }[] }) =>
  body.items.map((i) => i.addressText.replace(`${TAG} `, '')).sort()

beforeAll(async () => {
  await add('inside a', 1, 1)
  await add('inside b', 2, 2)
  await add('on the edge', 3, 3)
  await add('outside', 5, 5)
  await add('pending inside', 1.5, 1.5, 'pending')
  await add('disapproved inside', 1.6, 1.6, 'disapproved')
})
afterAll(async () => {
  await sql`delete from toilet_location where address_text like ${TAG + '%'}`
})

describe('GET /v1/locations?bbox=', () => {
  test('is public and answers in the shape of the contract', async () => {
    const res = await get(bbox(0, 0, 4, 4))
    expect(res.status).toBe(200)
    expect(violations('GET', '/v1/locations', 200, await res.json())).toBeNull()
  })

  test('lists approved toilets inside the box, and only those (scenarios 1, 10, 11)', async () => {
    const body = (await (await get(bbox(0, 0, 4, 4))).json()) as {
      items: { addressText: string }[]
    }
    expect(names(body)).toEqual(['inside a', 'inside b', 'on the edge'])
  })

  test('a smaller box lists fewer, and an empty area lists none', async () => {
    expect(names((await (await get(bbox(0, 0, 1.2, 1.2))).json()) as never)).toEqual(['inside a'])
    expect(
      ((await (await get(bbox(20, 20, 21, 21))).json()) as { items: unknown[] }).items,
    ).toEqual([])
  })

  test('each point carries its id, position, and name', async () => {
    const { items } = (await (await get(bbox(0.5, 0.5, 1.2, 1.2))).json()) as {
      items: { id: string; lat: number; lng: number; addressText: string }[]
    }
    expect(items).toHaveLength(1)
    expect(items[0]!.id).toMatch(/^[0-9a-f-]{36}$/)
    expect(items[0]!.lng).toBeCloseTo(lng(1), 4)
    expect(items[0]!.lat).toBeCloseTo(lat(1), 4)
  })

  test('works across the date line', async () => {
    const west = await add('west of the line', 0, 20)
    await sql`update toilet_location set geom = ST_SetSRID(ST_MakePoint(179.9, -20), 4326)::geography where id = ${west}`
    const east = await add('east of the line', 0, 20)
    await sql`update toilet_location set geom = ST_SetSRID(ST_MakePoint(-179.9, -20), 4326)::geography where id = ${east}`
    const body = (await (await get('179,-21,-179,-19')).json()) as {
      items: { addressText: string }[]
    }
    expect(names(body)).toEqual(['east of the line', 'west of the line'])
  })

  test('returns at most 5,000 points (FR-031, SC-008)', async () => {
    await sql`insert into toilet_location (geom, address_text, status, decided_at)
      select ST_SetSRID(ST_MakePoint(100 + (g % 100) * 0.001, 60 + (g / 100) * 0.001), 4326)::geography, ${TAG + ' bulk'}, 'approved', now()
      from generate_series(0, 5099) as g`
    const { items } = (await (await get('99,59,101,62')).json()) as { items: unknown[] }
    expect(items).toHaveLength(5000)
    await sql`delete from toilet_location where address_text = ${TAG + ' bulk'}`
  })

  test('refuses a box that is missing, malformed, or off the globe (422 with the contract error)', async () => {
    for (const box of ['', 'abc', '1,2,3', '1,2,3,x', '0,0,1,100', '200,0,201,1', '0,5,1,2']) {
      const res = await call(app, `/v1/locations?bbox=${encodeURIComponent(box)}`)
      expect(res.status, box).toBe(422)
      expect(violations('GET', '/v1/locations', 422, await res.json()), box).toBeNull()
    }
    expect((await call(app, '/v1/locations')).status).toBe(422)
  })
})
