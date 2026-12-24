// How fast the API answers when there is a lot of data (SC-008, SC-015). The limits are the spec's, and the
// data is far bigger than a launch needs: 5,000 toilets in one map area, and a Dashboard over 20,000 users with
// 200,000 days of activity.
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { buildApp } from '../../src/app'
import { sql } from '../../src/db/client'
import { bearer, call, signUp } from '../helpers'

const app = buildApp({ analyticsTtlMs: 0 })
const TAG = `perf-${crypto.randomUUID().slice(0, 8)}`

let admin = ''
beforeAll(async () => {
  const a = await signUp(app)
  admin = a.token!
  await sql`update "user" set role = 'admin' where id = ${a.user!.id}`
}, 60_000)

afterAll(async () => {
  await sql`delete from toilet_location where address_text like ${TAG + '%'}`
  await sql`delete from "user" where email like ${TAG + '%'}`
}, 60_000)

const timed = async <T>(run: () => T | Promise<T>) => {
  const started = performance.now()
  const result = await run()
  return { result, ms: performance.now() - started }
}

describe('the map with 5,000 toilets in view (SC-008)', () => {
  const bbox = '-179.9,-60.9,-179.1,-60.1'

  beforeAll(async () => {
    await sql`insert into toilet_location (geom, address_text, status, decided_at)
      select ST_SetSRID(ST_MakePoint(-179.8 + (n % 100) * 0.007, -60.8 + (n / 100) * 0.014), 4326)::geography,
             ${TAG + ' toilet '} || n, 'approved', now()
      from generate_series(0, 4999) as n`
  }, 60_000)

  test('answers with all of them in under a second', async () => {
    // One warm-up, so the first connection and the query plan are not part of the time.
    await call(app, `/v1/locations?bbox=${bbox}`)
    const { result, ms } = await timed(() => call(app, `/v1/locations?bbox=${bbox}`))
    const body = (await result.json()) as { items: { id: string }[] }
    expect(body.items).toHaveLength(5000)
    console.log(`SC-008: 5,000 toilets answered in ${ms.toFixed(0)} ms`)
    expect(ms).toBeLessThan(1000)
  })

  test('a smaller area inside it is fast too', async () => {
    const { result, ms } = await timed(() =>
      call(app, '/v1/locations?bbox=-179.8,-60.8,-179.5,-60.5'),
    )
    expect(((await result.json()) as { items: unknown[] }).items.length).toBeGreaterThan(0)
    expect(ms).toBeLessThan(500)
  })
})

describe('the admin Dashboard over a large history (SC-015)', () => {
  beforeAll(async () => {
    await sql`insert into "user" (id, name, email, email_verified, role, created_at, updated_at)
      select ${TAG} || '-' || n, 'Load ' || n, ${TAG} || n || '@poopal.test', true, 'user',
             now() - make_interval(days => (random() * 700)::int), now()
      from generate_series(1, 20000) as n`
    await sql`insert into activity_record (user_id, day)
      select u.id, (current_date - d)::date
      from "user" u cross join generate_series(0, 9) as d
      where u.id like ${TAG + '-%'}`
  }, 120_000)

  const get = (path: string) => call(app, path, { headers: bearer(admin) })

  test('the four counts and both charts arrive together in under 3 seconds', async () => {
    const { result, ms } = await timed(() =>
      Promise.all([
        get('/v1/admin/analytics/summary'),
        get('/v1/admin/analytics/registered-users?granularity=day'),
        get('/v1/admin/analytics/active-users?granularity=day'),
      ]),
    )
    expect(result.map((r) => r.status)).toEqual([200, 200, 200])
    console.log(`SC-015: Dashboard figures answered in ${ms.toFixed(0)} ms over 20,000 users`)
    expect(ms).toBeLessThan(3000)
  })

  test.each(['month', 'year'])('the %s view is fast too', async (granularity) => {
    const { result, ms } = await timed(() =>
      Promise.all([
        get(`/v1/admin/analytics/registered-users?granularity=${granularity}`),
        get(`/v1/admin/analytics/active-users?granularity=${granularity}`),
      ]),
    )
    expect(result.map((r) => r.status)).toEqual([200, 200])
    expect(ms).toBeLessThan(3000)
  })

  test('the figures are right at this size, not only fast', async () => {
    const summary = (await (await get('/v1/admin/analytics/summary')).json()) as {
      activeUsersToday: number
    }
    // Every generated user was active today (day offset 0).
    expect(summary.activeUsersToday).toBeGreaterThanOrEqual(20000)
  })
})
