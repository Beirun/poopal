// PUT and DELETE /v1/entries/{id} and GET /v1/entries/changes: how a signed-in user's entries reach the
// account and other devices (FR-025, FR-026).
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { buildApp } from '../../src/app'
import { sql } from '../../src/db/client'
import { createHub } from '../../src/services/realtime'
import { violations } from '../contract/support'
import { bearer, call, signUp, sleep } from '../helpers'

const hub = createHub(sql)
const app = buildApp({ hub })
const TAG = `entries-${crypto.randomUUID().slice(0, 8)}`

let approved = ''
let pending = ''

beforeAll(async () => {
  await hub.start()
  const [a] = await sql`insert into toilet_location (geom, address_text, status, decided_at)
    values (ST_SetSRID(ST_MakePoint(-40, 70), 4326)::geography, ${TAG + ' approved'}, 'approved', now()) returning id`
  const [p] = await sql`insert into toilet_location (geom, address_text, status)
    values (ST_SetSRID(ST_MakePoint(-40, 70.001), 4326)::geography, ${TAG + ' pending'}, 'pending') returning id`
  approved = a!.id as string
  pending = p!.id as string
})
afterAll(async () => {
  await sql`delete from poop_entry where location_id in ${sql([approved, pending])}`
  await sql`delete from toilet_location where address_text like ${TAG + '%'}`
  await hub.stop()
})

const put = (token: string | null, id: string, body: unknown) =>
  call(app, `/v1/entries/${id}`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json', ...(token ? bearer(token) : {}) },
    body: JSON.stringify(body),
  })
const del = (token: string | null, id: string) =>
  call(app, `/v1/entries/${id}`, { method: 'DELETE', headers: token ? bearer(token) : {} })
const changes = (token: string | null, query = '') =>
  call(app, `/v1/entries/changes${query}`, { headers: token ? bearer(token) : {} })

const home = (offsetMs = 0) => ({
  loggedAt: new Date(Date.now() + offsetMs).toISOString(),
  placeKind: 'home',
})

describe('PUT /v1/entries/{id}', () => {
  test('creates the entry once, and sending it again changes nothing (data-model.md poop_entry.id)', async () => {
    const { token, user } = await signUp(app)
    const id = crypto.randomUUID()
    const first = await put(token, id, home(-60_000))
    expect(first.status).toBe(201)
    const created = await first.json()
    expect(violations('PUT', `/v1/entries/${id}`, 201, created)).toBeNull()
    expect(created).toMatchObject({ id, placeKind: 'home' })

    const second = await put(token, id, home(-60_000))
    expect(second.status).toBe(200)
    expect(await second.json()).toEqual(created)
    const rows = await sql`select 1 from poop_entry where id = ${id} and user_id = ${user!.id}`
    expect(rows).toHaveLength(1)
  })

  test('needs a signed-in user', async () => {
    expect((await put(null, crypto.randomUUID(), home())).status).toBe(401)
  })

  test('checks the body: a location id is required exactly for a pinned place', async () => {
    const { token } = await signUp(app)
    const id = () => crypto.randomUUID()
    expect((await put(token, id(), { ...home(), placeKind: 'location' })).status).toBe(422)
    expect((await put(token, id(), { ...home(), locationId: approved })).status).toBe(422)
    expect((await put(token, id(), { ...home(), placeKind: 'office' })).status).toBe(422)
    expect((await put(token, 'not-a-uuid', home())).status).toBe(422)
    const error = await (await put(token, id(), { ...home(), placeKind: 'location' })).json()
    expect(violations('PUT', `/v1/entries/${id()}`, 422, error)).toBeNull()
  })

  test('a pinned place must be an approved location (poop_entry.location_id)', async () => {
    const { token } = await signUp(app)
    const pinned = (locationId: string) => ({ ...home(-1000), placeKind: 'location', locationId })
    expect((await put(token, crypto.randomUUID(), pinned(approved))).status).toBe(201)
    expect((await put(token, crypto.randomUUID(), pinned(pending))).status).toBe(422)
    expect((await put(token, crypto.randomUUID(), pinned(crypto.randomUUID()))).status).toBe(422)
  })

  test('the time may not be more than 5 minutes ahead (poop_entry.logged_at)', async () => {
    const { token } = await signUp(app)
    expect((await put(token, crypto.randomUUID(), home(4 * 60_000))).status).toBe(201)
    expect((await put(token, crypto.randomUUID(), home(6 * 60_000))).status).toBe(422)
  })

  test('a deleted entry is not brought back by sending it again (poop_entry.deleted_at)', async () => {
    const { token } = await signUp(app)
    const id = crypto.randomUUID()
    await put(token, id, home(-1000))
    await del(token, id)
    const again = await put(token, id, home(-1000))
    expect(again.status).toBe(200)
    const [row] = await sql`select deleted_at from poop_entry where id = ${id}`
    expect(row?.deleted_at).not.toBeNull()
  })

  test('one user cannot take another user’s entry id', async () => {
    const a = await signUp(app)
    const b = await signUp(app)
    const id = crypto.randomUUID()
    await put(a.token, id, home(-1000))
    expect((await put(b.token, id, home(-1000))).status).toBe(422)
  })
})

describe('DELETE /v1/entries/{id}', () => {
  test('marks the entry deleted, gives it a new change number, and can be repeated (poop_entry.change_seq)', async () => {
    const { token } = await signUp(app)
    const id = crypto.randomUUID()
    await put(token, id, home(-1000))
    const [before] = await sql`select change_seq from poop_entry where id = ${id}`
    expect((await del(token, id)).status).toBe(204)
    const [after] = await sql`select change_seq, deleted_at from poop_entry where id = ${id}`
    expect(Number(after!.change_seq)).toBeGreaterThan(Number(before!.change_seq))
    expect(after!.deleted_at).not.toBeNull()
    expect((await del(token, id)).status).toBe(204)
    expect((await del(token, crypto.randomUUID())).status).toBe(204)
  })

  test('cannot remove someone else’s entry', async () => {
    const a = await signUp(app)
    const b = await signUp(app)
    const id = crypto.randomUUID()
    await put(a.token, id, home(-1000))
    expect((await del(b.token, id)).status).toBe(204)
    const [row] = await sql`select deleted_at from poop_entry where id = ${id}`
    expect(row?.deleted_at).toBeNull()
  })

  test('needs a signed-in user', async () => {
    expect((await del(null, crypto.randomUUID())).status).toBe(401)
  })
})

describe('GET /v1/entries/changes', () => {
  test('lists creations and deletions in order, with deletions as tombstones', async () => {
    const { token } = await signUp(app)
    const ids = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()]
    for (const id of ids) await put(token, id, home(-1000))
    await del(token, ids[1]!)

    const res = await changes(token, '?since=0')
    expect(res.status).toBe(200)
    const body = (await res.json()) as {
      items: { id: string; seq: number; deleted: boolean; entry?: { id: string } }[]
      cursor: number
      hasMore: boolean
    }
    expect(violations('GET', '/v1/entries/changes', 200, body)).toBeNull()
    const seqs = body.items.map((item) => item.seq)
    expect(seqs).toEqual([...seqs].sort((x, y) => x - y))
    expect(body.items.map((item) => item.id).sort()).toEqual([...ids].sort())
    const tombstone = body.items.find((item) => item.id === ids[1])
    expect(tombstone).toMatchObject({ deleted: true })
    expect(tombstone?.entry).toBeUndefined()
    expect(body.items.find((item) => item.id === ids[0])).toMatchObject({
      deleted: false,
      entry: { id: ids[0] },
    })
    expect(body.cursor).toBe(Math.max(...seqs))
    expect(body.hasMore).toBe(false)

    const next = (await (await changes(token, `?since=${body.cursor}`)).json()) as {
      items: unknown[]
      cursor: number
    }
    expect(next.items).toHaveLength(0)
    expect(next.cursor).toBe(body.cursor)
  })

  test('pages with a limit and a cursor', async () => {
    const { token } = await signUp(app)
    for (let i = 0; i < 5; i++) await put(token, crypto.randomUUID(), home(-1000))
    const first = (await (await changes(token, '?since=0&limit=2')).json()) as {
      items: { id: string }[]
      cursor: number
      hasMore: boolean
    }
    expect(first.items).toHaveLength(2)
    expect(first.hasMore).toBe(true)
    const second = (await (
      await changes(token, `?since=${first.cursor}&limit=2`)
    ).json()) as typeof first
    const third = (await (
      await changes(token, `?since=${second.cursor}&limit=2`)
    ).json()) as typeof first
    expect(
      [first, second, third].flatMap((page) => page.items.map((item) => item.id)),
    ).toHaveLength(5)
    expect(third.hasMore).toBe(false)
  })

  test('shows only the caller’s own entries, and needs a signed-in user', async () => {
    const a = await signUp(app)
    const b = await signUp(app)
    await put(a.token, crypto.randomUUID(), home(-1000))
    expect(
      ((await (await changes(b.token, '?since=0')).json()) as { items: unknown[] }).items,
    ).toHaveLength(0)
    expect((await changes(null, '?since=0')).status).toBe(401)
  })
})

describe('telling the user’s other devices', () => {
  test('creating and deleting an entry announces entries.changed to that user only', async () => {
    const me = await signUp(app)
    const other = await signUp(app)
    const mine: unknown[] = []
    const theirs: unknown[] = []
    const stopMine = hub.subscribe({
      userId: me.user!.id,
      isAdmin: false,
      send: (m) => mine.push(m),
    })
    const stopTheirs = hub.subscribe({
      userId: other.user!.id,
      isAdmin: false,
      send: (m) => theirs.push(m),
    })
    const id = crypto.randomUUID()
    await put(me.token, id, home(-1000))
    await del(me.token, id)
    for (let i = 0; i < 40 && mine.length < 2; i++) await sleep(50)
    expect(mine).toHaveLength(2)
    expect(mine[0]).toMatchObject({ type: 'entries.changed' })
    expect(theirs).toHaveLength(0)
    stopMine()
    stopTheirs()
  })
})
