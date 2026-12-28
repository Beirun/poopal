// GET /v1/me/suggestions: the signed-in user's own suggestions for Suggestion History (US10; FR-052e).
import { afterAll, describe, expect, test } from 'vitest'
import { buildApp } from '../../src/app'
import { sql } from '../../src/db/client'
import { violations } from '../contract/support'
import { bearer, call, signUp } from '../helpers'

const app = buildApp()
const TAG = `mine-${crypto.randomUUID().slice(0, 8)}`

afterAll(async () => {
  await sql`delete from toilet_location where address_text like ${TAG + '%'}`
})

type Item = {
  id: string
  addressText: string
  status: string
  lat: number
  lng: number
  createdAt: string
}

const mine = (token?: string | null) =>
  call(app, '/v1/me/suggestions', { headers: token ? bearer(token) : {} })

async function location(by: string, label: string, status: string, createdAt: string) {
  const decidedAt = status === 'pending' ? null : createdAt
  const [row] = await sql`insert into toilet_location
      (geom, address_text, status, decided_at, submitted_by, created_at)
    values (ST_SetSRID(ST_MakePoint(-154.5, -34.5), 4326)::geography, ${`${TAG} ${label}`},
      ${status}, ${decidedAt}, ${by}, ${createdAt})
    returning id`
  return row!.id as string
}

describe('GET /v1/me/suggestions', () => {
  test('needs a signed-in user', async () => {
    const res = await mine()
    expect(res.status).toBe(401)
  })

  test('lists every suggestion the caller made, in any status, newest first, and nobody else’s', async () => {
    const me = await signUp(app)
    const other = await signUp(app)
    await location(me.user!.id, 'oldest', 'approved', '2026-12-01T08:00:00Z')
    await location(me.user!.id, 'middle', 'disapproved', '2026-12-10T08:00:00Z')
    await location(me.user!.id, 'newest', 'pending', '2026-12-20T08:00:00Z')
    await location(other.user!.id, 'theirs', 'pending', '2026-12-21T08:00:00Z')

    const res = await mine(me.token)
    expect(res.status).toBe(200)
    const body = (await res.json()) as { items: Item[] }
    expect(violations('GET', '/v1/me/suggestions', 200, body)).toBeNull()
    expect(body.items.map((i) => i.addressText.replace(`${TAG} `, ''))).toEqual([
      'newest',
      'middle',
      'oldest',
    ])
    expect(body.items.map((i) => i.status)).toEqual(['pending', 'disapproved', 'approved'])
    expect(body.items[0]).toMatchObject({ lat: -34.5, lng: -154.5 })
    expect(body.items[2]!.createdAt).toBe('2026-12-01T08:00:00.000Z')
  })

  test('is empty for someone who has suggested nothing', async () => {
    const fresh = await signUp(app)
    const body = (await (await mine(fresh.token)).json()) as { items: Item[] }
    expect(body.items).toEqual([])
  })
})
