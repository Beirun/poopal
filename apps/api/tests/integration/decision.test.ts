// POST /v1/locations/{id}/decision: an admin approves or disapproves a pending suggestion (US7 scenarios 9, 10, 11).
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { buildApp } from '../../src/app'
import { sql } from '../../src/db/client'
import { createHub, type EventType } from '../../src/services/realtime'
import { violations } from '../contract/support'
import { bearer, call, signUp, sleep } from '../helpers'

const hub = createHub(sql)
const app = buildApp({ hub })
const TAG = `decision-${crypto.randomUUID().slice(0, 8)}`

beforeAll(() => hub.start())
afterAll(async () => {
  await sql`delete from toilet_location where address_text like ${TAG + '%'}`
  await hub.stop()
})

const decide = (id: string, decision: unknown, token?: string | null) =>
  call(app, `/v1/locations/${id}/decision`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(token ? bearer(token) : {}) },
    body: JSON.stringify({ decision }),
  })

async function location(by: string | null, status = 'pending', label = 'x') {
  const decidedAt = status === 'pending' ? null : new Date().toISOString()
  const [row] = await sql`insert into toilet_location
      (geom, address_text, status, decided_at, submitted_by)
    values (ST_SetSRID(ST_MakePoint(-152.5, -32.5), 4326)::geography, ${`${TAG} ${label}`},
      ${status}, ${decidedAt}, ${by})
    returning id`
  return row!.id as string
}

async function admin() {
  const a = await signUp(app)
  await sql`update "user" set role = 'admin' where id = ${a.user!.id}`
  return { token: a.token!, id: a.user!.id }
}
const row = async (id: string) =>
  (await sql`select status, decided_by, decided_at from toilet_location where id = ${id}`)[0] as {
    status: string
    decided_by: string | null
    decided_at: Date | null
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

describe('who may decide', () => {
  test('signed out gets 401, a regular user 403, and nothing changes', async () => {
    const maker = await signUp(app)
    const id = await location(maker.user!.id)
    expect((await decide(id, 'approve')).status).toBe(401)
    const regular = await signUp(app)
    const res = await decide(id, 'approve', regular.token)
    expect(res.status).toBe(403)
    expect(violations('POST', `/v1/locations/${id}/decision`, 403, await res.json())).toBeNull()
    // Not even the person who made the suggestion can decide it.
    expect((await decide(id, 'approve', maker.token)).status).toBe(403)
    expect((await row(id)).status).toBe('pending')
  })
})

describe('applying a decision (scenarios 9 and 10)', () => {
  test('approving sets the status, the decider, and the time, and returns the location', async () => {
    const maker = await signUp(app)
    const boss = await admin()
    const id = await location(maker.user!.id)
    const res = await decide(id, 'approve', boss.token)
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(violations('POST', `/v1/locations/${id}/decision`, 200, body)).toBeNull()
    expect(body).toMatchObject({ id, status: 'approved' })
    const after = await row(id)
    expect(after.status).toBe('approved')
    expect(after.decided_by).toBe(boss.id)
    expect(after.decided_at).not.toBeNull()
  })

  test('an approved toilet is on the map for everyone, and counts as a location', async () => {
    const maker = await signUp(app)
    const boss = await admin()
    const id = await location(maker.user!.id)
    const bbox = '-152.6,-32.6,-152.4,-32.4'
    const before = (await (await call(app, `/v1/locations?bbox=${bbox}`)).json()) as {
      items: { id: string }[]
    }
    expect(before.items.some((i) => i.id === id)).toBe(false)
    await decide(id, 'approve', boss.token)
    const after = (await (await call(app, `/v1/locations?bbox=${bbox}`)).json()) as {
      items: { id: string }[]
    }
    expect(after.items.some((i) => i.id === id)).toBe(true)
  })

  test('disapproving keeps it off the map for good, and the submitter still sees it as Disapproved', async () => {
    const maker = await signUp(app)
    const boss = await admin()
    const id = await location(maker.user!.id)
    const res = await decide(id, 'disapprove', boss.token)
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ id, status: 'disapproved' })
    const map = (await (
      await call(app, '/v1/locations?bbox=-152.6,-32.6,-152.4,-32.4')
    ).json()) as { items: { id: string }[] }
    expect(map.items.some((i) => i.id === id)).toBe(false)
    // It leaves the list of pending suggestions, and its submitter can still open it (Suggestion History).
    const list = (await (
      await call(app, '/v1/locations/list?limit=100', { headers: bearer(maker.token) })
    ).json()) as { items: { id: string; status: string }[] }
    expect(list.items.some((i) => i.id === id)).toBe(false)
    const own = (await (
      await call(app, `/v1/locations/${id}`, { headers: bearer(maker.token) })
    ).json()) as { status: string }
    expect(own.status).toBe('disapproved')
  })

  test('the pending count of the submitter goes down by one', async () => {
    const maker = await signUp(app)
    const boss = await admin()
    const first = await location(maker.user!.id)
    await location(maker.user!.id)
    const me = async () =>
      (
        (await (await call(app, '/v1/me', { headers: bearer(maker.token) })).json()) as {
          suggestions: { pending: number }
        }
      ).suggestions.pending
    expect(await me()).toBe(2)
    await decide(first, 'approve', boss.token)
    expect(await me()).toBe(1)
  })
})

describe('only a pending suggestion changes (scenario 11)', () => {
  test.each(['approved', 'disapproved'])(
    'a %s location answers 409 already_decided and stays as it was',
    async (status) => {
      const maker = await signUp(app)
      const boss = await admin()
      const other = await admin()
      const id = await location(maker.user!.id)
      await decide(id, status === 'approved' ? 'approve' : 'disapprove', other.token)
      const before = await row(id)
      for (const decision of ['approve', 'disapprove']) {
        const res = await decide(id, decision, boss.token)
        expect(res.status).toBe(409)
        const body = await res.json()
        expect(body.code).toBe('already_decided')
        expect(violations('POST', `/v1/locations/${id}/decision`, 409, body)).toBeNull()
      }
      expect(await row(id)).toEqual(before)
      expect((await row(id)).decided_by).toBe(other.id)
    },
  )

  test('two admins deciding at the same moment get exactly one success and one 409', async () => {
    const maker = await signUp(app)
    const [a, b] = [await admin(), await admin()]
    for (let round = 0; round < 5; round += 1) {
      const id = await location(maker.user!.id)
      const [x, y] = await Promise.all([
        decide(id, 'approve', a.token),
        decide(id, 'disapprove', b.token),
      ])
      expect([x.status, y.status].sort()).toEqual([200, 409])
      const winner = x.status === 200 ? a : b
      expect((await row(id)).decided_by).toBe(winner.id)
    }
  })

  test('an unknown location is 404, and a bad body is 422', async () => {
    const boss = await admin()
    expect((await decide(crypto.randomUUID(), 'approve', boss.token)).status).toBe(404)
    const id = await location(null)
    for (const decision of ['maybe', '', null, 5]) {
      const res = await decide(id, decision, boss.token)
      expect(res.status, String(decision)).toBe(422)
    }
    expect((await row(id)).status).toBe('pending')
  })
})

describe('what is announced, and to whom', () => {
  test('approval tells signed-in viewers it was decided, everyone that it is on the map, and the submitter their new count', async () => {
    const maker = await signUp(app)
    const bystander = await signUp(app)
    const boss = await admin()
    const otherAdmin = await admin()
    const id = await location(maker.user!.id)
    const signedOut = listen({})
    const forMaker = listen({ userId: maker.user!.id })
    const forBystander = listen({ userId: bystander.user!.id })
    const forAdmin = listen({ userId: otherAdmin.id, isAdmin: true })

    await decide(id, 'approve', boss.token)
    await settle()

    // Every list shows pending suggestions, signed out included, so everyone hears the decision.
    for (const l of [forMaker, forAdmin, forBystander, signedOut])
      expect(l.of('location.decided')[0]?.data).toMatchObject({ id, status: 'approved' })
    for (const l of [signedOut, forMaker, forBystander, forAdmin])
      expect(l.of('location.approved')[0]?.data).toMatchObject({
        id,
        addressText: `${TAG} x`,
        lat: -32.5,
        lng: -152.5,
      })
    expect(forMaker.of('quota.changed')[0]?.data).toEqual({ pending: 0, limit: 5 })
    // The count of waiting suggestions stays private.
    expect(forBystander.of('quota.changed')).toHaveLength(0)
    expect(forAdmin.of('quota.changed')).toHaveLength(0)
    for (const l of [signedOut, forMaker, forBystander, forAdmin]) l.stop()
  })

  test('disapproval is never announced to the public map', async () => {
    const maker = await signUp(app)
    const boss = await admin()
    const id = await location(maker.user!.id)
    const signedOut = listen({})
    const forMaker = listen({ userId: maker.user!.id })
    await decide(id, 'disapprove', boss.token)
    await settle()
    expect(signedOut.of('location.approved')).toHaveLength(0)
    expect(forMaker.of('location.decided')[0]?.data).toMatchObject({ id, status: 'disapproved' })
    expect(forMaker.of('location.approved')).toHaveLength(0)
    expect(forMaker.of('quota.changed')[0]?.data).toEqual({ pending: 0, limit: 5 })
    signedOut.stop()
    forMaker.stop()
  })

  test('a refused second decision announces nothing', async () => {
    const maker = await signUp(app)
    const boss = await admin()
    const id = await location(maker.user!.id)
    await decide(id, 'approve', boss.token)
    await settle()
    const forMaker = listen({ userId: maker.user!.id })
    await decide(id, 'disapprove', boss.token)
    await settle()
    expect(forMaker.seen).toHaveLength(0)
    forMaker.stop()
  })
})
