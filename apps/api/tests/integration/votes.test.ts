// PUT /v1/locations/{id}/vote: regular users upvote or downvote suggestions waiting for review (US6 scenarios
// 10 to 14; FR-052a to FR-052d; data-model.md location_vote).
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { buildApp } from '../../src/app'
import { sql } from '../../src/db/client'
import { createHub, type EventType } from '../../src/services/realtime'
import { violations } from '../contract/support'
import { bearer, call, json, signUp, sleep } from '../helpers'

const hub = createHub(sql)
const app = buildApp({ hub })
const TAG = `votes-${crypto.randomUUID().slice(0, 8)}`

beforeAll(() => hub.start())
afterAll(async () => {
  await sql`delete from toilet_location where address_text like ${TAG + '%'}`
  await hub.stop()
})

type Vote = 'up' | 'down' | 'none'
type Result = { id: string; voteCount: number; myVote: 'up' | 'down' | null }
type Item = { id: string; voteCount: number; myVote: 'up' | 'down' | null; isOwn: boolean }

const vote = (id: string, value: unknown, token?: string | null) =>
  call(app, `/v1/locations/${id}/vote`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json', ...(token ? bearer(token) : {}) },
    body: JSON.stringify({ vote: value }),
  })

const voted = async (id: string, value: Vote, token?: string | null) => {
  const res = await vote(id, value, token)
  expect(res.status).toBe(200)
  return (await res.json()) as Result
}

async function location(by: string | null, status = 'pending', label = 'x') {
  const decidedAt = status === 'pending' ? null : new Date().toISOString()
  const [row] = await sql`insert into toilet_location
      (geom, address_text, status, decided_at, submitted_by)
    values (ST_SetSRID(ST_MakePoint(-153.5, -33.5), 4326)::geography, ${`${TAG} ${label}`},
      ${status}, ${decidedAt}, ${by})
    returning id`
  return row!.id as string
}

async function admin() {
  const a = await signUp(app)
  await sql`update "user" set role = 'admin' where id = ${a.user!.id}`
  return { token: a.token!, id: a.user!.id }
}

/** The row for one location in this caller's list, read from every page. */
async function listRow(id: string, token?: string | null): Promise<Item | undefined> {
  let cursor: string | null = null
  for (let pages = 0; pages < 200; pages += 1) {
    const query: string = `?limit=100${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`
    const res = await call(app, `/v1/locations/list${query}`, {
      headers: token ? bearer(token) : {},
    })
    const body = (await res.json()) as { items: Item[]; nextCursor: string | null }
    const hit = body.items.find((i) => i.id === id)
    if (hit || !body.nextCursor) return hit
    cursor = body.nextCursor
  }
  return undefined
}

type Seen = { type: EventType; data: Record<string, unknown> }
function listen(who: { userId?: string; isAdmin?: boolean }) {
  const seen: Seen[] = []
  const stop = hub.subscribe({
    userId: who.userId,
    isAdmin: who.isAdmin ?? false,
    send: (m) => seen.push(m as Seen),
  })
  return { seen, stop, of: (type: EventType) => seen.filter((m) => m.type === type) }
}
const settle = () => sleep(250)

describe('voting on a pending suggestion (scenarios 10 and 11)', () => {
  test('an upvote counts one, and the answer matches the contract', async () => {
    const maker = await signUp(app)
    const voter = await signUp(app)
    const id = await location(maker.user!.id)
    const res = await vote(id, 'up', voter.token)
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(violations('PUT', `/v1/locations/${id}/vote`, 200, body)).toBeNull()
    expect(body).toEqual({ id, voteCount: 1, myVote: 'up' })
  })

  test('the same vote again changes nothing, none removes it, and the other one switches it', async () => {
    const maker = await signUp(app)
    const voter = await signUp(app)
    const id = await location(maker.user!.id)
    expect(await voted(id, 'up', voter.token)).toMatchObject({ voteCount: 1, myVote: 'up' })
    expect(await voted(id, 'up', voter.token)).toMatchObject({ voteCount: 1, myVote: 'up' })
    expect(await voted(id, 'down', voter.token)).toMatchObject({ voteCount: -1, myVote: 'down' })
    expect(await voted(id, 'none', voter.token)).toMatchObject({ voteCount: 0, myVote: null })
  })

  test('the count is upvotes minus downvotes across users', async () => {
    const maker = await signUp(app)
    const [a, b, c] = await Promise.all([signUp(app), signUp(app), signUp(app)])
    const id = await location(maker.user!.id)
    await voted(id, 'up', a.token)
    await voted(id, 'up', b.token)
    expect(await voted(id, 'down', c.token)).toMatchObject({ voteCount: 1, myVote: 'down' })
  })

  test('a burst of votes from one user leaves exactly one vote counted', async () => {
    const maker = await signUp(app)
    const voter = await signUp(app)
    const id = await location(maker.user!.id)
    await Promise.all(
      (['up', 'down', 'up', 'up', 'down', 'up'] as Vote[]).map((v) => vote(id, v, voter.token)),
    )
    const [row] = await sql`select count(*)::int as n from location_vote where location_id = ${id}`
    expect(row!.n).toBe(1)
  })

  test('a value other than up, down, or none is a validation error', async () => {
    const maker = await signUp(app)
    const voter = await signUp(app)
    const id = await location(maker.user!.id)
    for (const value of ['sideways', 1, null]) {
      const res = await vote(id, value, voter.token)
      expect(res.status, String(value)).toBe(422)
    }
  })
})

describe('who may vote, and on what (FR-052b to FR-052d)', () => {
  test('signed out is 401', async () => {
    const maker = await signUp(app)
    const id = await location(maker.user!.id)
    const res = await vote(id, 'up')
    expect(res.status).toBe(401)
  })

  test('the person who made the suggestion can vote on it like anyone (Update 10)', async () => {
    const maker = await signUp(app)
    const id = await location(maker.user!.id)
    expect(await voted(id, 'up', maker.token)).toMatchObject({ voteCount: 1, myVote: 'up' })
    expect(await voted(id, 'down', maker.token)).toMatchObject({ voteCount: -1, myVote: 'down' })
    expect(await voted(id, 'none', maker.token)).toMatchObject({ voteCount: 0, myVote: null })
  })

  test('an admin cannot vote (403)', async () => {
    const maker = await signUp(app)
    const boss = await admin()
    const id = await location(maker.user!.id)
    expect((await vote(id, 'up', boss.token)).status).toBe(403)
  })

  test.each([['approved'], ['disapproved']])(
    'a location that is %s takes no votes (409 already_decided)',
    async (status) => {
      const maker = await signUp(app)
      const voter = await signUp(app)
      const id = await location(maker.user!.id, status)
      const res = await vote(id, 'up', voter.token)
      expect(res.status).toBe(409)
      const body = (await res.json()) as { code: string }
      expect(body.code).toBe('already_decided')
      expect(violations('PUT', `/v1/locations/${id}/vote`, 409, body)).toBeNull()
    },
  )

  test('an unknown location is 404', async () => {
    const voter = await signUp(app)
    expect((await vote(crypto.randomUUID(), 'up', voter.token)).status).toBe(404)
  })

  test('once decided, the count stays as it was and later votes are refused', async () => {
    const maker = await signUp(app)
    const voter = await signUp(app)
    const late = await signUp(app)
    const boss = await admin()
    const id = await location(maker.user!.id)
    await voted(id, 'up', voter.token)
    await call(app, `/v1/locations/${id}/decision`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...bearer(boss.token) },
      body: JSON.stringify({ decision: 'approve' }),
    })
    expect((await vote(id, 'down', late.token)).status).toBe(409)
    expect((await vote(id, 'none', voter.token)).status).toBe(409)
    const [count] =
      await sql`select coalesce(sum(value), 0)::int as n from location_vote where location_id = ${id}`
    expect(count!.n).toBe(1)
    // A decided suggestion leaves the list (FR-049).
    expect(await listRow(id, voter.token)).toBeUndefined()
  })
})

describe('what the list shows (FR-050, FR-052c)', () => {
  let id = ''
  const maker = { token: null as string | null }
  const voter = { token: null as string | null }
  const bystander = { token: null as string | null }
  const boss = { token: '' }

  beforeAll(async () => {
    const m = await signUp(app)
    maker.token = m.token
    voter.token = (await signUp(app)).token
    bystander.token = (await signUp(app)).token
    boss.token = (await admin()).token
    id = await location(m.user!.id, 'pending', 'shown')
    await voted(id, 'down', voter.token)
  })

  test('each viewer sees the count, their own vote, and whether the suggestion is theirs', async () => {
    expect(await listRow(id, voter.token)).toMatchObject({
      voteCount: -1,
      myVote: 'down',
      isOwn: false,
    })
    expect(await listRow(id, bystander.token)).toMatchObject({
      voteCount: -1,
      myVote: null,
      isOwn: false,
    })
    expect(await listRow(id, maker.token)).toMatchObject({
      voteCount: -1,
      myVote: null,
      isOwn: true,
    })
    expect(await listRow(id, boss.token)).toMatchObject({ voteCount: -1, myVote: null })
  })

  test('a location nobody voted on counts zero', async () => {
    const m = await signUp(app)
    const fresh = await location(m.user!.id, 'pending', 'fresh')
    expect(await listRow(fresh)).toMatchObject({ voteCount: 0, myVote: null, isOwn: false })
  })
})

describe('what is announced (FR-052, SC-023)', () => {
  test('a vote tells every open list the new count, signed out included, since they all show it', async () => {
    const maker = await signUp(app)
    const voter = await signUp(app)
    const bystander = await signUp(app)
    const boss = await admin()
    const id = await location(maker.user!.id)
    const signedOut = listen({})
    const forBystander = listen({ userId: bystander.user!.id })
    const forAdmin = listen({ userId: boss.id, isAdmin: true })

    await voted(id, 'up', voter.token)
    await settle()

    for (const l of [forBystander, forAdmin, signedOut])
      expect(l.of('location.voted')[0]?.data).toEqual({ id, voteCount: 1 })
    for (const l of [signedOut, forBystander, forAdmin]) l.stop()
  })

  test('a refused vote announces nothing', async () => {
    const maker = await signUp(app)
    const id = await location(maker.user!.id, 'approved')
    const forMaker = listen({ userId: maker.user!.id })
    await vote(id, 'up', maker.token)
    await settle()
    expect(forMaker.of('location.voted')).toHaveLength(0)
    forMaker.stop()
  })
})

describe('deleting an account (FR-075)', () => {
  test('removes that person’s votes from every count', async () => {
    const maker = await signUp(app)
    const leaver = await signUp(app)
    const stays = await signUp(app)
    const id = await location(maker.user!.id)
    await voted(id, 'up', leaver.token)
    await voted(id, 'up', stays.token)
    const res = await call(
      app,
      '/api/auth/delete-user',
      json({ password: leaver.password }, bearer(leaver.token)),
    )
    expect(res.status).toBe(200)
    expect(await listRow(id, stays.token)).toMatchObject({ voteCount: 1, myVote: 'up' })
  })
})
