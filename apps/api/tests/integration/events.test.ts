// GET /v1/events per contracts/realtime-events.md.
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { buildApp } from '../../src/app'
import { sql } from '../../src/db/client'
import { createHub, publishEvent } from '../../src/services/realtime'
import { bearer, signUp, sleep } from '../helpers'

const hub = createHub(sql)
const app = buildApp({ hub, pingIntervalMs: 150 })

beforeAll(() => hub.start())
afterAll(() => hub.stop())

type Message = { event: string; data: unknown }

/** Opens the stream and collects parsed messages until you stop it. */
async function open(token?: string | null) {
  const res = await app.request('/v1/events', { headers: token ? bearer(token) : {} })
  expect(res.status).toBe(200)
  expect(res.headers.get('content-type')).toContain('text/event-stream')
  const reader = res.body!.getReader()
  const decoder = new TextDecoder()
  const messages: Message[] = []
  let buffer = ''
  let done = false
  const pump = (async () => {
    while (!done) {
      const chunk = await reader.read().catch(() => ({ done: true, value: undefined }))
      if (chunk.done) return
      buffer += decoder.decode(chunk.value)
      let split: number
      while ((split = buffer.indexOf('\n\n')) >= 0) {
        const block = buffer.slice(0, split)
        buffer = buffer.slice(split + 2)
        const event = /^event: (.*)$/m.exec(block)?.[1]
        const data = /^data: (.*)$/m.exec(block)?.[1]
        if (event) messages.push({ event, data: data ? JSON.parse(data) : null })
      }
    }
  })()
  return {
    messages,
    types: () => messages.map((m) => m.event),
    async waitFor(type: string, ms = 2000) {
      const end = Date.now() + ms
      while (Date.now() < end) {
        const hit = messages.find((m) => m.event === type)
        if (hit) return hit
        await sleep(20)
      }
      return undefined
    },
    async close() {
      done = true
      await reader.cancel().catch(() => {})
      await pump
    },
  }
}

const approved = { id: crypto.randomUUID(), lat: 14.6, lng: 121, addressText: 'Somewhere' }

describe('the event stream', () => {
  test('a signed-out stream opens with a ready event and gets public events', async () => {
    const stream = await open()
    expect(await stream.waitFor('ready')).toBeDefined()
    const sent = performance.now()
    await publishEvent(sql, { type: 'location.approved', data: approved, to: { public: true } })
    expect(await stream.waitFor('location.approved')).toMatchObject({ data: approved })
    expect(performance.now() - sent).toBeLessThan(2000)
    await stream.close()
  })

  test('a signed-out stream never gets private events', async () => {
    const stream = await open()
    await stream.waitFor('ready')
    await publishEvent(sql, {
      type: 'quota.changed',
      data: { pending: 1, limit: 5 },
      to: { userIds: ['someone'] },
    })
    await publishEvent(sql, {
      type: 'location.submitted',
      data: { id: 'x' },
      to: { admins: true, userIds: ['someone'] },
    })
    await publishEvent(sql, { type: 'location.approved', data: approved, to: { public: true } })
    await stream.waitFor('location.approved')
    expect(stream.types()).not.toContain('quota.changed')
    expect(stream.types()).not.toContain('location.submitted')
    await stream.close()
  })

  test('a signed-in user gets their own events and not another user’s', async () => {
    const me = await signUp(app)
    const other = await signUp(app)
    const stream = await open(me.token)
    await stream.waitFor('ready')
    await publishEvent(sql, {
      type: 'quota.changed',
      data: { pending: 4, limit: 5 },
      to: { userIds: [other.user!.id] },
    })
    await publishEvent(sql, {
      type: 'quota.changed',
      data: { pending: 2, limit: 5 },
      to: { userIds: [me.user!.id] },
    })
    const got = await stream.waitFor('quota.changed')
    expect(got?.data).toEqual({ pending: 2, limit: 5 })
    await sleep(150)
    expect(stream.messages.filter((m) => m.event === 'quota.changed')).toHaveLength(1)
    await stream.close()
  })

  test('admins get suggestions and decisions for everyone, regular users only their own', async () => {
    const admin = await signUp(app)
    await sql`update "user" set role = 'admin' where id = ${admin.user!.id}`
    const submitter = await signUp(app)
    const bystander = await signUp(app)
    const streams = {
      admin: await open(admin.token),
      submitter: await open(submitter.token),
      bystander: await open(bystander.token),
    }
    await Promise.all(Object.values(streams).map((s) => s.waitFor('ready')))
    await publishEvent(sql, {
      type: 'location.submitted',
      data: { id: 'l1', status: 'pending', addressText: 'x', lat: 1, lng: 2 },
      to: { admins: true, userIds: [submitter.user!.id] },
    })
    expect(await streams.admin.waitFor('location.submitted')).toBeDefined()
    expect(await streams.submitter.waitFor('location.submitted')).toBeDefined()
    await sleep(150)
    expect(streams.bystander.types()).not.toContain('location.submitted')
    await Promise.all(Object.values(streams).map((s) => s.close()))
  })

  test('an event for everyone signed in reaches regular users and admins, and not signed-out streams', async () => {
    const admin = await signUp(app)
    await sql`update "user" set role = 'admin' where id = ${admin.user!.id}`
    const regular = await signUp(app)
    const streams = {
      admin: await open(admin.token),
      regular: await open(regular.token),
      signedOut: await open(),
    }
    await Promise.all(Object.values(streams).map((s) => s.waitFor('ready')))
    await publishEvent(sql, {
      type: 'location.voted',
      data: { id: 'l1', voteCount: 3 },
      to: { signedIn: true },
    })
    expect((await streams.admin.waitFor('location.voted'))?.data).toEqual({
      id: 'l1',
      voteCount: 3,
    })
    expect((await streams.regular.waitFor('location.voted'))?.data).toEqual({
      id: 'l1',
      voteCount: 3,
    })
    await sleep(150)
    expect(streams.signedOut.types()).not.toContain('location.voted')
    await Promise.all(Object.values(streams).map((s) => s.close()))
  })

  test('an idle stream gets a ping (the interval is short in tests)', async () => {
    const stream = await open()
    expect(await stream.waitFor('ping', 1500)).toBeDefined()
    await stream.close()
  })

  test('the hub forgets a client once it leaves', async () => {
    const before = hub.subscriberCount()
    const stream = await open()
    await stream.waitFor('ready')
    expect(hub.subscriberCount()).toBe(before + 1)
    await stream.close()
    await sleep(100)
    expect(hub.subscriberCount()).toBe(before)
  })
})
