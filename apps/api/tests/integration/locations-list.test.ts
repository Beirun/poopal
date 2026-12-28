// GET /v1/locations/list: what the list drawer shows each kind of caller (US6 scenarios 2 and 9; FR-049).
import { beforeAll, describe, expect, test } from 'vitest'
import { buildApp } from '../../src/app'
import { sql } from '../../src/db/client'
import { violations } from '../contract/support'
import { bearer, call, signUp } from '../helpers'

const app = buildApp()
const TAG = `list-${crypto.randomUUID().slice(0, 8)}`

type Item = { id: string; addressText: string; status: string; lat: number; lng: number }
type Page = { items: Item[]; nextCursor: string | null }

const get = (query = '', token?: string | null) =>
  call(app, `/v1/locations/list${query}`, { headers: token ? bearer(token) : {} })

/** Every page of the list, in order, read with a small page size so cursors are exercised. */
async function everything(token?: string | null, limit = 3): Promise<Item[]> {
  const all: Item[] = []
  let cursor: string | null = null
  for (let pages = 0; pages < 500; pages += 1) {
    const query: string = `?limit=${limit}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`
    const res = await get(query, token)
    expect(res.status).toBe(200)
    const body = (await res.json()) as Page
    all.push(...body.items)
    if (!body.nextCursor) return all
    cursor = body.nextCursor
  }
  throw new Error('the list never ended')
}

const mine = (items: Item[]) => items.filter((i) => i.addressText.startsWith(TAG))
const labels = (items: Item[]) => mine(items).map((i) => i.addressText.replace(`${TAG} `, ''))

async function location(label: string, status: string, submittedBy: string | null) {
  const decidedAt = status === 'pending' ? null : new Date().toISOString()
  const [row] = await sql`insert into toilet_location
      (geom, address_text, status, decided_at, submitted_by)
    values (ST_SetSRID(ST_MakePoint(-151.5, -31.5), 4326)::geography, ${`${TAG} ${label}`},
      ${status}, ${decidedAt}, ${submittedBy})
    returning id`
  return row!.id as string
}

describe('GET /v1/locations/list', () => {
  const owner = { token: null as string | null, id: '' }
  const other = { token: null as string | null, id: '' }
  const admin = { token: null as string | null }

  beforeAll(async () => {
    const o = await signUp(app)
    owner.token = o.token
    owner.id = o.user!.id
    const p = await signUp(app)
    other.token = p.token
    other.id = p.user!.id
    const a = await signUp(app)
    admin.token = a.token
    await sql`update "user" set role = 'admin' where id = ${a.user!.id}`

    // Created oldest first, so the newest should come first in the list.
    await location('approved-by-owner', 'approved', owner.id)
    await location('approved-by-other', 'approved', other.id)
    await location('pending-by-owner', 'pending', owner.id)
    await location('disapproved-by-owner', 'disapproved', owner.id)
    await location('pending-by-other', 'pending', other.id)
    await location('disapproved-by-other', 'disapproved', other.id)
  })

  test('a signed-out caller reads approved locations only (scenario 9)', async () => {
    const items = mine(await everything(null))
    expect(items.map((i) => i.status)).toEqual(['approved', 'approved'])
    expect(labels(items).sort()).toEqual(['approved-by-other', 'approved-by-owner'])
  })

  test('a regular user sees approved ones, everyone’s pending ones, and only their own disapproved ones (scenario 2)', async () => {
    const items = await everything(owner.token)
    expect(labels(items).sort()).toEqual([
      'approved-by-other',
      'approved-by-owner',
      'disapproved-by-owner',
      'pending-by-other',
      'pending-by-owner',
    ])
  })

  test('another user gets the mirror image: both pending ones, but only their own disapproved one', async () => {
    const items = await everything(other.token)
    expect(labels(items)).toContain('pending-by-owner')
    expect(labels(items)).not.toContain('disapproved-by-owner')
    expect(labels(items)).toContain('pending-by-other')
    expect(labels(items)).toContain('disapproved-by-other')
  })

  test('an admin sees every location, and the pending ones come first', async () => {
    const items = await everything(admin.token)
    expect(labels(items).sort()).toEqual([
      'approved-by-other',
      'approved-by-owner',
      'disapproved-by-other',
      'disapproved-by-owner',
      'pending-by-other',
      'pending-by-owner',
    ])
    const firstOther = items.findIndex((i) => i.status !== 'pending')
    expect(firstOther).toBeGreaterThan(-1)
    expect(items.slice(firstOther).some((i) => i.status === 'pending')).toBe(false)
  })

  test('newest first within a status group', async () => {
    const items = mine(await everything(owner.token))
    // Created in this order: approved-by-owner, approved-by-other, pending-by-owner, disapproved-by-owner,
    // pending-by-other.
    expect(items.map((i) => i.addressText.replace(`${TAG} `, ''))).toEqual([
      'pending-by-other',
      'disapproved-by-owner',
      'pending-by-owner',
      'approved-by-other',
      'approved-by-owner',
    ])
  })

  test('paging never repeats or skips a row, whatever the page size', async () => {
    for (const limit of [1, 2, 7, 100]) {
      const items = await everything(admin.token, limit)
      const ids = items.map((i) => i.id)
      expect(new Set(ids).size).toBe(ids.length)
      expect(mine(items)).toHaveLength(6)
    }
    const whole = (await everything(admin.token, 100)).map((i) => i.id)
    expect((await everything(admin.token, 2)).map((i) => i.id)).toEqual(whole)
  })

  test('the last page has no cursor, and an empty tail is fine', async () => {
    const res = await get('?limit=100', owner.token)
    const body = (await res.json()) as Page
    if (body.items.length < 100) expect(body.nextCursor).toBeNull()
  })

  test('each row has the id, text, status, pin position, and votes, and matches the contract', async () => {
    const res = await get('?limit=100', owner.token)
    const body = await res.json()
    expect(violations('GET', '/v1/locations/list', 200, body)).toBeNull()
    const row = mine((body as Page).items).find((i) => i.addressText.endsWith('pending-by-owner'))
    expect(row).toMatchObject({
      status: 'pending',
      lat: -31.5,
      lng: -151.5,
      voteCount: 0,
      myVote: null,
      isOwn: true,
    })
  })

  test('a limit outside 1 to 100 or a garbled cursor is refused with a validation error', async () => {
    for (const query of ['?limit=0', '?limit=101', '?limit=abc', '?cursor=not-a-cursor']) {
      const res = await get(query, owner.token)
      expect(res.status, query).toBe(422)
      expect(((await res.json()) as { code: string }).code).toBe('validation_failed')
    }
  })

  test('the list route is not mistaken for a location id', async () => {
    const res = await get('', null)
    expect(res.status).toBe(200)
    expect(Array.isArray(((await res.json()) as Page).items)).toBe(true)
  })

  test('an invalid token reads as signed out', async () => {
    const items = mine(await everything('nonsense'))
    expect(items.every((i) => i.status === 'approved')).toBe(true)
  })
})
