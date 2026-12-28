// The sample data from `pnpm env:reset` (FR-078).
import { describe, expect, test } from 'vitest'
import { SEED_LOCATIONS, SEED_PENDING } from '../../seed/locations'
import { runSeed, SEED_PASSWORD, SEED_USERS } from '../../seed/seed'
import { buildApp } from '../../src/app'
import { sql } from '../../src/db/client'
import { call, json } from '../helpers'

describe('seed', () => {
  test('creates the test accounts, with two admins so a second can review at the same time, and can be run twice', async () => {
    await runSeed()
    await runSeed()
    for (const account of SEED_USERS) {
      const rows = await sql`select role from "user" where email = ${account.email}`
      expect(rows).toHaveLength(1)
      expect(rows[0]?.role).toBe(account.role)
    }
    expect(SEED_USERS.filter((account) => account.role === 'admin').map((a) => a.email)).toEqual([
      'admin@poopal.test',
      'admin2@poopal.test',
    ])
  })

  test('the seeded accounts can sign in with the documented password', async () => {
    await runSeed()
    const app = buildApp()
    for (const account of SEED_USERS) {
      const res = await call(
        app,
        '/api/auth/sign-in/email',
        json({ email: account.email, password: SEED_PASSWORD }),
      )
      expect(res.status, account.email).toBe(200)
    }
  })
})

describe('seeded toilet locations (data-model.md toilet_location.status, toilet_location.address_text, toilet_location.geom)', () => {
  test('are approved, close to the test position, and not duplicated by a second run', async () => {
    await runSeed()
    await runSeed()
    const ids = SEED_LOCATIONS.map((location) => location.id)
    const rows = await sql`select id, status, address_text,
        ST_Distance(geom, ST_SetSRID(ST_MakePoint(120.9842, 14.5995), 4326)::geography) as meters
      from toilet_location where id in ${sql(ids)}`
    expect(rows).toHaveLength(SEED_LOCATIONS.length)
    expect(SEED_LOCATIONS.length).toBeGreaterThanOrEqual(6)
    for (const row of rows) {
      expect(row.status).toBe('approved')
      expect(String(row.address_text).length).toBeGreaterThan(0)
      expect(Number(row.meters)).toBeLessThan(3000)
    }
  })

  test('include a toilet with a bidet, a floor number, and a nearby note, and one with none of them', async () => {
    expect(SEED_LOCATIONS.some((l) => l.hasBidet && l.floorNumber !== null && l.nearby)).toBe(true)
    expect(SEED_LOCATIONS.some((l) => !l.hasBidet && l.floorNumber === null && !l.nearby)).toBe(
      true,
    )
  })
})

describe('seeded suggestions waiting for review (FR-078; data-model.md toilet_location.status, submitted_by)', () => {
  test('there are several pending suggestions, from two different users, none visible on the public map', async () => {
    await runSeed()
    await runSeed()
    const rows = await sql`select l.status, l.submitted_by, u.email,
        ST_Distance(l.geom, ST_SetSRID(ST_MakePoint(120.9842, 14.5995), 4326)::geography) as meters
      from toilet_location l join "user" u on u.id = l.submitted_by
      where l.id in ${sql(SEED_PENDING.map((p) => p.id))}`
    expect(rows).toHaveLength(SEED_PENDING.length)
    expect(rows.every((r) => r.status === 'pending')).toBe(true)
    expect(new Set(rows.map((r) => r.email)).size).toBeGreaterThanOrEqual(2)
    expect(rows.every((r) => Number(r.meters) < 3000)).toBe(true)
  })

  test('each starts with its submitter’s own upvote, like a real suggestion (FR-045)', async () => {
    await runSeed()
    await runSeed()
    const votes = await sql`select v.value, v.user_id = l.submitted_by as own
      from location_vote v join toilet_location l on l.id = v.location_id
      where l.id in ${sql(SEED_PENDING.map((p) => p.id))}`
    expect(votes).toHaveLength(SEED_PENDING.length)
    expect(votes.every((v) => v.own === true && v.value === 1)).toBe(true)
  })

  test('one user has exactly 5 waiting, so the add button can be seen grayed out', async () => {
    await runSeed()
    const rows =
      await sql`select u.email, count(*)::int as n from toilet_location l join "user" u on u.id = l.submitted_by
      where l.status = 'pending' and u.email = 'user2@poopal.test' group by u.email`
    expect(rows[0]?.n).toBe(5)
  })

  test('the test user has room for more, and nothing pending is ever the admin’s', async () => {
    await runSeed()
    const user =
      await sql`select count(*)::int as n from toilet_location l join "user" u on u.id = l.submitted_by where l.status = 'pending' and u.email = 'user@poopal.test'`
    expect(user[0]?.n).toBeLessThan(5)
    const admin =
      await sql`select count(*)::int as n from toilet_location l join "user" u on u.id = l.submitted_by where l.status = 'pending' and u.email = 'admin@poopal.test'`
    expect(admin[0]?.n).toBe(0)
  })
})

describe('seeded usage history for the admin analytics (data-model.md activity_record.day, user.created_at)', () => {
  const demo = () =>
    sql`select id, created_at, role from "user" where email like 'demo-%@poopal.test'`

  test('adds demo accounts created over more than a year, none of them admins', async () => {
    await runSeed()
    const rows = await demo()
    expect(rows.length).toBeGreaterThanOrEqual(30)
    const times = rows.map((r) => new Date(r.created_at as string).getTime())
    const spreadDays = (Math.max(...times) - Math.min(...times)) / 86_400_000
    expect(spreadDays).toBeGreaterThan(300)
    expect(rows.every((r) => r.role === 'user')).toBe(true)
    // None is created in the future, and some were created recently enough to show in the day chart.
    expect(Math.max(...times)).toBeLessThanOrEqual(Date.now())
    expect(times.filter((t) => t > Date.now() - 30 * 86_400_000).length).toBeGreaterThan(0)
  })

  test('gives them activity on different days, never before they existed or in the future', async () => {
    await runSeed()
    const rows = await sql`select u.created_at, a.day::text as day
      from activity_record a join "user" u on u.id = a.user_id where u.email like 'demo-%@poopal.test'`
    expect(rows.length).toBeGreaterThan(100)
    expect(new Set(rows.map((r) => r.day)).size).toBeGreaterThan(20)
    for (const row of rows) {
      const day = new Date(`${row.day}T00:00:00Z`).getTime()
      expect(day).toBeLessThanOrEqual(Date.now())
      expect(day + 86_400_000).toBeGreaterThan(new Date(row.created_at as string).getTime())
    }
  })

  test('a second run changes nothing in the counts', async () => {
    await runSeed()
    const count = async () => ({
      users: (await demo()).length,
      activity: Number(
        (
          await sql`select count(*)::int as n from activity_record a join "user" u on u.id = a.user_id where u.email like 'demo-%@poopal.test'`
        )[0]?.n,
      ),
    })
    const first = await count()
    await runSeed()
    expect(await count()).toEqual(first)
  })

  test('the demo accounts are not in the list of accounts that can sign in', async () => {
    expect(SEED_USERS.some((a) => a.email.startsWith('demo-'))).toBe(false)
  })
})
