// The live events a suggestion produces, and who receives them (US5 scenario 14; contracts/realtime-events.md).
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { buildApp } from '../../src/app'
import { sql } from '../../src/db/client'
import { createGeocoder, type GeocodeProvider } from '../../src/services/geocoder'
import { createHub, type EventType } from '../../src/services/realtime'
import { bearer, call, signUp, sleep } from '../helpers'

const quiet: GeocodeProvider = { search: async () => [], reverse: async () => null }
const hub = createHub(sql)
const app = buildApp({ hub, geocoder: createGeocoder({ provider: quiet, minGapMs: 0 }) })

beforeAll(() => hub.start())
afterAll(async () => {
  await sql`delete from toilet_location where ST_Y(geom::geometry) between -61 and -59 and ST_X(geom::geometry) between -141 and -139`
  await hub.stop()
})

const pin = (n: number) => ({ lat: -60 + n * 0.001, lng: -140 + n * 0.001 })
const suggest = (token: string | null, n: number) =>
  call(app, '/v1/locations', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(token ? bearer(token) : {}) },
    body: JSON.stringify(pin(n)),
  })

type Seen = { type: EventType; data: Record<string, unknown> }

/** Listens like an open screen would, as a given kind of caller. */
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

describe('a regular user’s suggestion', () => {
  test('tells every open list, and the person who made it their new count of waiting suggestions (scenario 14)', async () => {
    const maker = await signUp(app)
    const adminUser = await signUp(app)
    await sql`update "user" set role = 'admin' where id = ${adminUser.user!.id}`
    const bystander = await signUp(app)
    const signedOut = listen({})
    const forMaker = listen({ userId: maker.user!.id })
    const forAdmin = listen({ userId: adminUser.user!.id, isAdmin: true })
    const forBystander = listen({ userId: bystander.user!.id })

    const created = await (await suggest(maker.token, 1)).json()
    await settle()

    // Every list shows pending suggestions now, signed out included, so they all hear about a new one (FR-049).
    for (const listener of [forMaker, forAdmin, forBystander, signedOut]) {
      const [submitted] = listener.of('location.submitted')
      expect(submitted?.data).toMatchObject({ id: created.id, status: 'pending' })
    }
    expect(forMaker.of('quota.changed')[0]?.data).toEqual({ pending: 1, limit: 5 })

    // The count of waiting suggestions is private.
    expect(forBystander.of('quota.changed')).toHaveLength(0)
    expect(signedOut.of('quota.changed')).toHaveLength(0)
    expect(forAdmin.of('quota.changed')).toHaveLength(0)
    for (const l of [signedOut, forMaker, forAdmin, forBystander]) l.stop()
  })

  test('is not announced to the public map, since it is not approved yet', async () => {
    const maker = await signUp(app)
    const signedOut = listen({})
    await suggest(maker.token, 2)
    await settle()
    expect(signedOut.of('location.approved')).toHaveLength(0)
    signedOut.stop()
  })

  test('each new suggestion carries the running count, so the add button can follow it (FR-038)', async () => {
    const maker = await signUp(app)
    const forMaker = listen({ userId: maker.user!.id })
    for (let i = 0; i < 3; i++) await suggest(maker.token, 10 + i)
    await settle()
    expect(
      forMaker
        .of('quota.changed')
        .map((m) => m.data.pending)
        .sort(),
    ).toEqual([1, 2, 3])
    forMaker.stop()
  })

  test('a refused suggestion at the limit announces nothing', async () => {
    const maker = await signUp(app)
    for (let i = 0; i < 5; i++) await suggest(maker.token, 20 + i)
    await settle()
    const forMaker = listen({ userId: maker.user!.id })
    const forAdmin = listen({ isAdmin: true })
    expect((await suggest(maker.token, 30)).status).toBe(409)
    await settle()
    expect(forMaker.seen).toHaveLength(0)
    expect(forAdmin.seen).toHaveLength(0)
    forMaker.stop()
    forAdmin.stop()
  })
})

describe('an admin’s suggestion', () => {
  test('is announced to everyone as approved, signed out included, and sends no quota change (FR-046)', async () => {
    const adminUser = await signUp(app)
    await sql`update "user" set role = 'admin' where id = ${adminUser.user!.id}`
    const signedOut = listen({})
    const regular = listen({ userId: 'someone-else' })
    const forAdmin = listen({ userId: adminUser.user!.id, isAdmin: true })

    const created = await (await suggest(adminUser.token, 40)).json()
    await settle()

    for (const listener of [signedOut, regular, forAdmin]) {
      expect(listener.of('location.approved')[0]?.data).toMatchObject({
        id: created.id,
        addressText: expect.any(String),
      })
    }
    expect(forAdmin.of('quota.changed')).toHaveLength(0)
    expect(forAdmin.of('location.submitted')).toHaveLength(0)
    for (const l of [signedOut, regular, forAdmin]) l.stop()
  })
})

describe('only what was saved is announced', () => {
  test('a suggestion that fails halfway announces nothing, because events go out with the save', async () => {
    const maker = await signUp(app)
    const forMaker = listen({ userId: maker.user!.id })
    const res = await call(app, '/v1/locations', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...bearer(maker.token) },
      body: JSON.stringify({ ...pin(50), photoIds: [crypto.randomUUID()] }),
    })
    expect(res.status).toBe(422)
    await settle()
    expect(forMaker.seen).toHaveLength(0)
    forMaker.stop()
  })
})
