// The admin analytics: counts and series, computed from the records (US8 scenarios 2 to 10; SC-014; FR-060 to FR-068).
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { buildApp } from '../../src/app'
import { sql, db } from '../../src/db/client'
import { fixedClock } from '../../src/lib/clock'
import { createAnalytics } from '../../src/services/analytics'
import { violations } from '../contract/support'
import { bearer, call, signUp } from '../helpers'

const app = buildApp({ analyticsTtlMs: 0 })
const DAY = 86_400_000
const created: string[] = []
const TAG = `analytics-${crypto.randomUUID().slice(0, 8)}`

type Series = { granularity: string; points: { period: string; value: number }[] }
type Summary = {
  activeUsersToday: number
  newUsersToday: number
  totalLocations: number
  pendingLocations: number
  asOf: string
}

let adminToken = ''
beforeAll(async () => {
  const a = await signUp(app)
  created.push(a.user!.id)
  await sql`update "user" set role = 'admin' where id = ${a.user!.id}`
  adminToken = a.token!
})
afterAll(async () => {
  await sql`delete from toilet_location where address_text like ${TAG + '%'}`
  if (created.length) await sql`delete from "user" where id in ${sql(created)}`
})

const get = (path: string, token: string | null = adminToken) =>
  call(app, path, { headers: token ? bearer(token) : {} })
const summary = async () => (await (await get('/v1/admin/analytics/summary')).json()) as Summary
const series = async (kind: 'registered-users' | 'active-users', granularity: string) =>
  (await (await get(`/v1/admin/analytics/${kind}?granularity=${granularity}`)).json()) as Series
const at = (s: Series, period: string) => s.points.find((p) => p.period === period)?.value

async function person(createdAt?: string) {
  const u = await signUp(app)
  created.push(u.user!.id)
  if (createdAt) await sql`update "user" set created_at = ${createdAt} where id = ${u.user!.id}`
  return u.user!.id
}
const active = (userId: string, day: string) =>
  sql`insert into activity_record (user_id, day) values (${userId}, ${day}) on conflict do nothing`
const utcDay = (ms: number) => new Date(ms).toISOString().slice(0, 10)
const today = () => utcDay(Date.now())
async function location(status: string) {
  await sql`insert into toilet_location (geom, address_text, status, decided_at)
    values (ST_SetSRID(ST_MakePoint(-153.5, -33.5), 4326)::geography, ${`${TAG} ${status}`}, ${status},
      ${status === 'pending' ? null : new Date().toISOString()})`
}

describe('who may ask', () => {
  const paths = [
    '/v1/admin/analytics/summary',
    '/v1/admin/analytics/registered-users?granularity=day',
    '/v1/admin/analytics/active-users?granularity=day',
  ]
  test.each(paths)('%s is 401 signed out and 403 for a regular user', async (path) => {
    expect((await get(path, null)).status).toBe(401)
    const regular = await signUp(app)
    created.push(regular.user!.id)
    const res = await get(path, regular.token)
    expect(res.status).toBe(403)
    expect(violations('GET', path, 403, await res.json())).toBeNull()
  })
})

describe('the four counts (scenarios 2 to 4, 8; FR-060 to FR-063)', () => {
  test('matches the contract and carries only counts and a time', async () => {
    const res = await get('/v1/admin/analytics/summary')
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(violations('GET', '/v1/admin/analytics/summary', 200, body)).toBeNull()
    expect(Object.keys(body).sort()).toEqual([
      'activeUsersToday',
      'asOf',
      'newUsersToday',
      'pendingLocations',
      'totalLocations',
    ])
    expect(Number.isNaN(Date.parse(body.asOf))).toBe(false)
  })

  test('new users today and users active today follow the records exactly', async () => {
    const before = await summary()
    const [a, b, c] = [await person(), await person(), await person()]
    // An account from last week is not new today, but may be active today.
    const old = await person(new Date(Date.now() - 9 * DAY).toISOString())
    await active(a, today())
    await active(b, today())
    await active(old, today())
    await active(c, utcDay(Date.now() - DAY))
    const after = await summary()
    expect(after.newUsersToday - before.newUsersToday).toBe(3)
    expect(after.activeUsersToday - before.activeUsersToday).toBe(3)
  })

  test('a user who was active more than once today counts once', async () => {
    const before = await summary()
    const user = await person()
    await active(user, today())
    await active(user, today())
    expect((await summary()).activeUsersToday - before.activeUsersToday).toBe(1)
  })

  test('total locations counts approved ones, and suggested counts pending ones, and a disapproved one neither', async () => {
    const before = await summary()
    await location('approved')
    await location('approved')
    await location('pending')
    await location('disapproved')
    const after = await summary()
    expect(after.totalLocations - before.totalLocations).toBe(2)
    expect(after.pendingLocations - before.pendingLocations).toBe(1)
  })

  test('follows a suggestion being decided at once when the cache is off', async () => {
    await location('pending')
    const before = await summary()
    await sql`update toilet_location set status = 'approved', decided_at = now() where id = (
      select id from toilet_location where address_text = ${TAG + ' pending'} and status = 'pending' limit 1)`
    const after = await summary()
    expect(after.pendingLocations).toBe(before.pendingLocations - 1)
    expect(after.totalLocations).toBe(before.totalLocations + 1)
  })

  test('a deleted account no longer counts as new or active', async () => {
    const before = await summary()
    const user = await person()
    await active(user, today())
    await sql`delete from "user" where id = ${user}`
    const after = await summary()
    expect(after.newUsersToday).toBe(before.newUsersToday)
    expect(after.activeUsersToday).toBe(before.activeUsersToday)
  })
})

describe('registered users over time (scenario 5; FR-064)', () => {
  test('per day: the last 30 days, oldest first, ending today, as a running total', async () => {
    const s = await series('registered-users', 'day')
    expect(violations('GET', '/v1/admin/analytics/registered-users', 200, s)).toBeNull()
    expect(s.granularity).toBe('day')
    expect(s.points).toHaveLength(30)
    expect(s.points.at(-1)!.period).toBe(today())
    expect(s.points[0]!.period).toBe(utcDay(Date.now() - 29 * DAY))
    const periods = s.points.map((p) => p.period)
    expect([...periods].sort()).toEqual(periods)
    expect(new Set(periods).size).toBe(30)
    const values = s.points.map((p) => p.value)
    expect(values).toEqual([...values].sort((x, y) => x - y))
  })

  test('a new account raises that day and every later day, and no earlier one', async () => {
    const before = await series('registered-users', 'day')
    const when = new Date(Date.now() - 10 * DAY)
    when.setUTCHours(12, 0, 0, 0)
    await person(when.toISOString())
    const after = await series('registered-users', 'day')
    for (const p of before.points) {
      const delta = at(after, p.period)! - p.value
      expect(delta, p.period).toBe(p.period >= utcDay(when.getTime()) ? 1 : 0)
    }
  })

  test('accounts from before the window are in the total from the first day', async () => {
    const before = await series('registered-users', 'day')
    await person(new Date(Date.now() - 200 * DAY).toISOString())
    const after = await series('registered-users', 'day')
    expect(after.points[0]!.value - before.points[0]!.value).toBe(1)
  })

  test('per month: 12 months ending this month, with the running total', async () => {
    const s = await series('registered-users', 'month')
    expect(s.points).toHaveLength(12)
    expect(s.points.at(-1)!.period).toBe(today().slice(0, 7))
    expect(s.points.every((p) => /^\d{4}-\d{2}$/.test(p.period))).toBe(true)
    const values = s.points.map((p) => p.value)
    expect(values).toEqual([...values].sort((x, y) => x - y))
  })

  test('per year: every year since the first account, ending this year', async () => {
    const first = new Date(Date.UTC(new Date().getUTCFullYear() - 2, 5, 15))
    await person(first.toISOString())
    const s = await series('registered-users', 'year')
    expect(s.points.at(-1)!.period).toBe(today().slice(0, 4))
    expect(s.points.every((p) => /^\d{4}$/.test(p.period))).toBe(true)
    const years = s.points.map((p) => Number(p.period))
    expect(years[0]).toBeLessThanOrEqual(first.getUTCFullYear())
    expect(years).toEqual(Array.from({ length: years.length }, (_, i) => years[0]! + i))
  })

  test('rejects a granularity that is not day, month, or year', async () => {
    for (const q of ['', '?granularity=week', '?granularity=']) {
      const res = await get(`/v1/admin/analytics/registered-users${q}`)
      expect(res.status, q).toBe(422)
      expect((await res.json()).code).toBe('validation_failed')
    }
  })

  test('a deleted account leaves the total', async () => {
    const user = await person()
    const before = await series('registered-users', 'day')
    await sql`delete from "user" where id = ${user}`
    const after = await series('registered-users', 'day')
    expect(at(after, today())).toBe(at(before, today())! - 1)
  })
})

describe('active users per period (scenarios 6 and 7; FR-065)', () => {
  test('per day: 30 days, each bar is the number of different users that day, and quiet days are 0', async () => {
    const before = await series('active-users', 'day')
    expect(violations('GET', '/v1/admin/analytics/active-users', 200, before)).toBeNull()
    expect(before.points).toHaveLength(30)
    expect(before.points.at(-1)!.period).toBe(today())
    const [a, b] = [await person(), await person()]
    const d5 = utcDay(Date.now() - 5 * DAY)
    const d6 = utcDay(Date.now() - 6 * DAY)
    await active(a, d5)
    await active(b, d5)
    await active(a, d6)
    const after = await series('active-users', 'day')
    for (const p of before.points) {
      const expected = p.period === d5 ? 2 : p.period === d6 ? 1 : 0
      expect(at(after, p.period)! - p.value, p.period).toBe(expected)
    }
    expect(after.points.every((p) => Number.isInteger(p.value) && p.value >= 0)).toBe(true)
  })

  test('per month: a person active on several days of a month counts once for that month', async () => {
    const before = await series('active-users', 'month')
    const user = await person()
    // Three days in the same month, five months back. Midday of the 10th, 11th, and 12th.
    const base = new Date()
    base.setUTCDate(1)
    base.setUTCMonth(base.getUTCMonth() - 5)
    const month = base.toISOString().slice(0, 7)
    for (const d of ['10', '11', '12']) await active(user, `${month}-${d}`)
    const after = await series('active-users', 'month')
    expect(before.points).toHaveLength(12)
    expect(at(after, month)! - at(before, month)!).toBe(1)
  })

  test('per year: the year total counts each person once', async () => {
    const before = await series('active-users', 'year')
    const user = await person()
    const year = today().slice(0, 4)
    await active(user, `${year}-01-02`)
    await active(user, `${year}-01-03`)
    const after = await series('active-users', 'year')
    expect(at(after, year)! - at(before, year)!).toBe(1)
    expect(after.points.at(-1)!.period).toBe(year)
  })

  test('a deleted account leaves the bars', async () => {
    const user = await person()
    await active(user, utcDay(Date.now() - 2 * DAY))
    const before = await series('active-users', 'day')
    await sql`delete from "user" where id = ${user}`
    const after = await series('active-users', 'day')
    expect(at(after, utcDay(Date.now() - 2 * DAY))).toBe(
      at(before, utcDay(Date.now() - 2 * DAY))! - 1,
    )
  })

  test('shows only counts: no user ids, emails, or names anywhere in the answers', async () => {
    const user = await person()
    await active(user, today())
    const texts = [
      await (await get('/v1/admin/analytics/summary')).text(),
      await (await get('/v1/admin/analytics/active-users?granularity=day')).text(),
      await (await get('/v1/admin/analytics/registered-users?granularity=day')).text(),
    ]
    for (const text of texts) {
      expect(text).not.toContain(user)
      expect(text).not.toMatch(/@poopal\.test|Test User/)
    }
  })
})

describe('boundaries, with a fixed clock (UTC)', () => {
  const clock = fixedClock(new Date('2031-03-01T00:00:30Z'))
  const analytics = createAnalytics(db, { clock, summaryTtlMs: 0, seriesTtlMs: 0 })

  afterAll(async () => {
    await sql`delete from "user" where created_at >= '2031-01-01'`
  })

  test('the last second of a day and the first second of the next belong to different days', async () => {
    const before = await analytics.registeredUsers('day')
    const one = await person('2031-02-28T23:59:59Z')
    const two = await person('2031-03-01T00:00:00Z')
    const after = await analytics.registeredUsers('day')
    expect(one).not.toBe(two)
    expect(after.points.at(-1)!.period).toBe('2031-03-01')
    expect(after.points.at(-2)!.period).toBe('2031-02-28')
    expect(at(after, '2031-02-27')! - at(before, '2031-02-27')!).toBe(0)
    expect(at(after, '2031-02-28')! - at(before, '2031-02-28')!).toBe(1)
    expect(at(after, '2031-03-01')! - at(before, '2031-03-01')!).toBe(2)
  })

  test('"today" in the summary is the UTC day of the clock', async () => {
    const before = await analytics.summary()
    const early = await person('2031-03-01T00:00:00Z')
    const yesterday = await person('2031-02-28T23:59:59Z')
    await active(early, '2031-03-01')
    await active(yesterday, '2031-02-28')
    const after = await analytics.summary()
    expect(after.newUsersToday - before.newUsersToday).toBe(1)
    expect(after.activeUsersToday - before.activeUsersToday).toBe(1)
    expect(after.asOf).toBe('2031-03-01T00:00:30.000Z')
  })

  test('months run from the 1st, so the last day of a month is in that month', async () => {
    const before = await analytics.registeredUsers('month')
    await person('2031-01-31T23:59:59Z')
    const after = await analytics.registeredUsers('month')
    expect(after.points.at(-1)!.period).toBe('2031-03')
    expect(at(after, '2031-01')! - at(before, '2031-01')!).toBe(1)
    expect(at(after, '2030-12')! - at(before, '2030-12')!).toBe(0)
  })

  test('twelve months back from March is April of the year before', async () => {
    const s = await analytics.activeUsers('month')
    expect(s.points[0]!.period).toBe('2030-04')
    expect(s.points).toHaveLength(12)
  })

  test('30 days back from the first of March is the 30th of January, even in a short February', async () => {
    const s = await analytics.activeUsers('day')
    expect(s.points[0]!.period).toBe('2031-01-31')
    expect(s.points).toHaveLength(30)
  })

  test('with no users and no activity at all, every figure is zero and nothing fails', async () => {
    // A clock far in the past, before any account exists.
    const empty = createAnalytics(db, {
      clock: fixedClock(new Date('1990-06-15T12:00:00Z')),
      summaryTtlMs: 0,
      seriesTtlMs: 0,
    })
    expect(await empty.summary()).toMatchObject({ activeUsersToday: 0, newUsersToday: 0 })
    for (const g of ['day', 'month', 'year'] as const) {
      for (const s of [await empty.registeredUsers(g), await empty.activeUsers(g)]) {
        expect(s.points.length).toBeGreaterThan(0)
        expect(s.points.every((p) => p.value === 0)).toBe(true)
      }
    }
  })
})

describe('keeping the answer for a short time (FR-068)', () => {
  test('is the same answer inside the time, and fresh after it', async () => {
    const clock = fixedClock(new Date('2031-06-01T10:00:00Z'))
    const analytics = createAnalytics(db, { clock, summaryTtlMs: 10_000, seriesTtlMs: 30_000 })
    const first = await analytics.summary()
    await location('pending')
    clock.advance(5_000)
    const second = await analytics.summary()
    expect(second).toEqual(first)
    clock.advance(6_000)
    const third = await analytics.summary()
    expect(third.pendingLocations).toBe(first.pendingLocations + 1)
    expect(third.asOf).not.toBe(first.asOf)
  })

  test('the series are kept for 30 seconds, and the summary for less than the one minute the spec allows', async () => {
    const clock = fixedClock(new Date('2031-06-01T10:00:00Z'))
    const analytics = createAnalytics(db, { clock, summaryTtlMs: 10_000, seriesTtlMs: 30_000 })
    const user = await person('2031-06-01T09:00:00Z')
    expect(user).toBeTruthy()
    const a = await analytics.registeredUsers('day')
    await person('2031-06-01T09:30:00Z')
    clock.advance(20_000)
    expect(await analytics.registeredUsers('day')).toEqual(a)
    clock.advance(11_000)
    expect((await analytics.registeredUsers('day')).points.at(-1)!.value).toBe(
      a.points.at(-1)!.value + 1,
    )
  })
})
