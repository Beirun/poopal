// POST /v1/activity: a signed-in user was active today (US8 scenario 3; FR-066).
import { afterAll, describe, expect, test } from 'vitest'
import { buildApp } from '../../src/app'
import { sql } from '../../src/db/client'
import { violations } from '../contract/support'
import { bearer, call, signUp } from '../helpers'

const app = buildApp()
const DAY = 86_400_000
const created: string[] = []

afterAll(async () => {
  if (created.length) await sql`delete from "user" where id in ${sql(created)}`
})

async function person() {
  const u = await signUp(app)
  created.push(u.user!.id)
  return { id: u.user!.id, token: u.token! }
}

const ping = (token: string | null, occurredAt: unknown) =>
  call(app, '/v1/activity', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(token ? bearer(token) : {}) },
    body: JSON.stringify(occurredAt === undefined ? {} : { occurredAt }),
  })
const iso = (ms: number) => new Date(ms).toISOString()
const utcDay = (ms: number) => iso(ms).slice(0, 10)
const rows = (id: string) =>
  sql`select day::text as day, created_at from activity_record where user_id = ${id} order by day`

describe('recording a ping', () => {
  test('is 401 without a valid token', async () => {
    const res = await ping(null, iso(Date.now()))
    expect(res.status).toBe(401)
    expect(violations('POST', '/v1/activity', 401, await res.json())).toBeNull()
    expect((await ping('nonsense', iso(Date.now()))).status).toBe(401)
  })

  test('records the day, answers 204 with no body', async () => {
    const me = await person()
    const res = await ping(me.token, iso(Date.now()))
    expect(res.status).toBe(204)
    expect(await res.text()).toBe('')
    expect((await rows(me.id)).map((r) => r.day)).toEqual([utcDay(Date.now())])
  })

  test('keeps one row per user per UTC day, however many pings come', async () => {
    const me = await person()
    for (let n = 0; n < 4; n += 1)
      expect((await ping(me.token, iso(Date.now() - n * 1000))).status).toBe(204)
    expect(await rows(me.id)).toHaveLength(1)
  })

  test('a repeat changes nothing, including when the first ping arrived', async () => {
    const me = await person()
    await ping(me.token, iso(Date.now()))
    const [first] = await rows(me.id)
    await new Promise((resolve) => setTimeout(resolve, 30))
    await ping(me.token, iso(Date.now()))
    const [second] = await rows(me.id)
    expect(new Date(second!.created_at).getTime()).toBe(new Date(first!.created_at).getTime())
  })

  test('a different day is a second row', async () => {
    const me = await person()
    await ping(me.token, iso(Date.now()))
    await ping(me.token, iso(Date.now() - 2 * DAY))
    expect((await rows(me.id)).map((r) => r.day)).toEqual(
      [utcDay(Date.now() - 2 * DAY), utcDay(Date.now())].sort(),
    )
  })

  test('the day is the UTC day, so the last second and the first second of a day are different days', async () => {
    const me = await person()
    const midnight = Date.UTC(2020, 0, 1)
    const day = Math.floor((Date.now() - 3 * DAY) / DAY) * DAY
    expect(midnight).toBeLessThan(day)
    await ping(me.token, iso(day - 1000))
    await ping(me.token, iso(day))
    expect((await rows(me.id)).map((r) => r.day)).toEqual([utcDay(day - 1000), utcDay(day)])
  })

  test('a time with an offset is counted on its UTC day', async () => {
    const me = await person()
    // 00:30 at +08:00 is 16:30 UTC on the day before.
    const base = new Date(Date.now() - 2 * DAY)
    const local = `${utcDay(base.getTime())}T00:30:00+08:00`
    await ping(me.token, local)
    expect((await rows(me.id)).map((r) => r.day)).toEqual([utcDay(new Date(local).getTime())])
  })

  test('each person has their own row', async () => {
    const [a, b] = [await person(), await person()]
    await ping(a.token, iso(Date.now()))
    expect(await rows(a.id)).toHaveLength(1)
    expect(await rows(b.id)).toHaveLength(0)
  })
})

describe('late pings from an offline phone', () => {
  test('count for the day they happened, up to 7 days back', async () => {
    const me = await person()
    expect((await ping(me.token, iso(Date.now() - 6 * DAY))).status).toBe(204)
    expect((await rows(me.id)).map((r) => r.day)).toEqual([utcDay(Date.now() - 6 * DAY)])
  })

  test('older than 7 days is refused', async () => {
    const me = await person()
    const res = await ping(me.token, iso(Date.now() - 7 * DAY - 60_000))
    expect(res.status).toBe(422)
    expect(violations('POST', '/v1/activity', 422, await res.json())).toBeNull()
    expect(await rows(me.id)).toHaveLength(0)
  })
})

describe('what is refused', () => {
  test('a time in the future, beyond a few minutes of clock difference', async () => {
    const me = await person()
    expect((await ping(me.token, iso(Date.now() + 60 * 60_000))).status).toBe(422)
    expect((await ping(me.token, iso(Date.now() + DAY))).status).toBe(422)
    expect(await rows(me.id)).toHaveLength(0)
  })

  test('a phone whose clock runs a minute fast is still accepted', async () => {
    const me = await person()
    expect((await ping(me.token, iso(Date.now() + 60_000))).status).toBe(204)
  })

  test.each([undefined, null, '', 'yesterday', '2026-13-45T00:00:00Z', 12345, {}])(
    'a missing or malformed time (%s)',
    async (value) => {
      const me = await person()
      const res = await ping(me.token, value)
      expect(res.status).toBe(422)
      expect((await res.json()).code).toBe('validation_failed')
      expect(await rows(me.id)).toHaveLength(0)
    },
  )
})

describe('deleting the account', () => {
  test('removes its activity with it', async () => {
    const me = await person()
    await ping(me.token, iso(Date.now()))
    await sql`delete from "user" where id = ${me.id}`
    expect(await rows(me.id)).toHaveLength(0)
  })
})
