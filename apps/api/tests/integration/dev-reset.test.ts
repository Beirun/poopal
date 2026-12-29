// A route that puts the sample data back, so browser tests can start clean. It exists only in development.
import { afterAll, describe, expect, test, vi } from 'vitest'
import { SEED_LOCATIONS, SEED_PENDING } from '../../seed/locations'
import { buildApp } from '../../src/app'
import { sql } from '../../src/db/client'
import { call, json, signUp } from '../helpers'

const app = buildApp({ devReset: true })
const prod = buildApp({ devReset: false })

afterAll(async () => {
  await sql`delete from poop_entry where location_id in (select id from toilet_location where address_text like 'reset-test %')`
  await sql`delete from toilet_location where address_text like 'reset-test %'`
})

const reset = (target: ReturnType<typeof buildApp> = app) =>
  call(target, '/dev/reset-suggestions', json({}))

describe('POST /dev/reset-suggestions', () => {
  test('does not exist in the production app', async () => {
    expect((await reset(prod)).status).toBe(404)
  })

  test('removes suggestions that tests added, and keeps the seeded ones', async () => {
    const { user } = await signUp(app)
    await sql`insert into toilet_location (geom, address_text, status, submitted_by)
      values (ST_SetSRID(ST_MakePoint(121, 14.6), 4326)::geography, 'reset-test added', 'pending', ${user!.id})`
    const before =
      await sql`select count(*)::int as n from toilet_location where address_text = 'reset-test added'`
    expect(before[0]?.n).toBe(1)

    const res = await reset()
    expect(res.status).toBe(200)
    expect(((await res.json()) as { removed: number }).removed).toBeGreaterThanOrEqual(1)

    const after =
      await sql`select count(*)::int as n from toilet_location where address_text = 'reset-test added'`
    expect(after[0]?.n).toBe(0)
    const seeded =
      await sql`select count(*)::int as n from toilet_location where id in ${sql(SEED_PENDING.map((p) => p.id))}`
    expect(seeded[0]?.n).toBe(SEED_PENDING.length)
  })

  test('puts the votes on the seeded suggestions back to only their submitters’ own upvotes (FR-052a)', async () => {
    const { user } = await signUp(app)
    const target = SEED_PENDING[0]!.id
    await sql`insert into location_vote (location_id, user_id, value) values (${target}, ${user!.id}, 1)`
    await sql`delete from location_vote where location_id = ${SEED_PENDING[1]!.id}`
    expect((await reset()).status).toBe(200)
    const votes = await sql`select v.location_id, v.value, v.user_id = l.submitted_by as own
      from location_vote v join toilet_location l on l.id = v.location_id
      where v.location_id in ${sql(SEED_PENDING.map((p) => p.id))}`
    expect(votes).toHaveLength(SEED_PENDING.length)
    expect(votes.every((v) => v.own === true && v.value === 1)).toBe(true)
  })

  test('leaves approved seed toilets and entries alone', async () => {
    const approvedBefore =
      await sql`select count(*)::int as n from toilet_location where status = 'approved' and id::text like '00000000-0000-4000-8000-0000000001%'`
    await reset()
    const approvedAfter =
      await sql`select count(*)::int as n from toilet_location where status = 'approved' and id::text like '00000000-0000-4000-8000-0000000001%'`
    expect(approvedAfter[0]?.n).toBe(approvedBefore[0]?.n)
  })

  test('also removes approved toilets an admin added during a test, but never the seeded ones', async () => {
    const { user } = await signUp(app)
    await sql`insert into toilet_location (geom, address_text, status, decided_at, submitted_by)
      values (ST_SetSRID(ST_MakePoint(121, 14.6), 4326)::geography, 'reset-test admin', 'approved', now(), ${user!.id})`
    await reset()
    const gone =
      await sql`select count(*)::int as n from toilet_location where address_text = 'reset-test admin'`
    expect(gone[0]?.n).toBe(0)
  })

  test('removes the pictures of what it removes, from the database', async () => {
    const { user } = await signUp(app)
    const [loc] = await sql`insert into toilet_location (geom, address_text, status, submitted_by)
      values (ST_SetSRID(ST_MakePoint(121, 14.6), 4326)::geography, 'reset-test pics', 'pending', ${user!.id}) returning id`
    await sql`insert into photo (location_id, uploader_id, storage_key, content_type, size_bytes, position)
      values (${loc!.id}, ${user!.id}, ${'photos/reset-' + crypto.randomUUID() + '.png'}, 'image/png', 10, 0)`
    await reset()
    const left = await sql`select count(*)::int as n from photo where location_id = ${loc!.id}`
    expect(left[0]?.n).toBe(0)
  })

  test('removes a test toilet even when someone logged an entry there', async () => {
    const { user } = await signUp(app)
    const [loc] =
      await sql`insert into toilet_location (geom, address_text, status, decided_at, submitted_by)
      values (ST_SetSRID(ST_MakePoint(121, 14.6), 4326)::geography, 'reset-test visited', 'approved', now(), ${user!.id}) returning id`
    await sql`insert into poop_entry (id, user_id, logged_at, place_kind, location_id)
      values (${crypto.randomUUID()}, ${user!.id}, now(), 'location', ${loc!.id})`
    const res = await reset()
    expect(res.status).toBe(200)
    expect((await sql`select 1 from toilet_location where id = ${loc!.id}`).length).toBe(0)
    expect((await sql`select 1 from poop_entry where location_id = ${loc!.id}`).length).toBe(0)
  })

  test('keeps entries logged at the seeded toilets', async () => {
    const { user } = await signUp(app)
    const [seeded] = await sql`select id from toilet_location where id = ${SEED_LOCATIONS[0]!.id}`
    const id = crypto.randomUUID()
    await sql`insert into poop_entry (id, user_id, logged_at, place_kind, location_id)
      values (${id}, ${user!.id}, now(), 'location', ${seeded!.id})`
    await reset()
    expect((await sql`select 1 from poop_entry where id = ${id}`).length).toBe(1)
  })

  test('puts the second test user back at exactly five waiting, and the first at two', async () => {
    const { user } = await signUp(app)
    await sql`insert into toilet_location (geom, address_text, status, submitted_by)
      select ST_SetSRID(ST_MakePoint(121, 14.6), 4326)::geography, 'reset-test extra', 'pending', id from "user" where email in ('user@poopal.test', 'user2@poopal.test')`
    expect(user).toBeTruthy()
    await reset()
    const counts =
      await sql`select u.email, count(*)::int as n from toilet_location l join "user" u on u.id = l.submitted_by
      where l.status = 'pending' and u.email in ('user@poopal.test', 'user2@poopal.test') group by u.email`
    const byEmail = Object.fromEntries(counts.map((c) => [c.email, c.n]))
    expect(byEmail['user2@poopal.test']).toBe(5)
    expect(byEmail['user@poopal.test']).toBe(2)
  })
})

describe('decisions on the seeded suggestions', () => {
  const pendingSeed = SEED_PENDING[0]!.id

  test('the reset undoes them, so each browser test starts from the same state', async () => {
    await sql`update toilet_location set status = 'disapproved', decided_at = now() where id = ${pendingSeed}`
    await reset()
    const [row] =
      await sql`select status, decided_at from toilet_location where id = ${pendingSeed}`
    expect(row).toMatchObject({ status: 'pending', decided_at: null })
  })

  test('and clears who decided them', async () => {
    const { user } = await signUp(app)
    await sql`update toilet_location set status = 'approved', decided_at = now(), decided_by = ${user!.id} where id = ${pendingSeed}`
    await reset()
    const [row] = await sql`select decided_by from toilet_location where id = ${pendingSeed}`
    expect(row?.decided_by).toBeNull()
  })
})

describe('in production', () => {
  test('the route is not mounted unless it is asked for, whatever else is configured', async () => {
    vi.resetModules()
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('AUTH_SECRET', 'x'.repeat(40))
    // Production refuses the development database and storage keys. This one is the same server, named differently.
    vi.stubEnv(
      'DATABASE_URL',
      'postgres://poopal:poopal@localhost:5433/poopal?application_name=production-test',
    )
    vi.stubEnv('S3_ACCESS_KEY', 'production-test-key')
    vi.stubEnv('S3_SECRET_KEY', 'production-test-secret-value')
    // Production also refuses the public Nominatim service (T186). Nothing here calls the geocoder.
    vi.stubEnv('GEOCODER_URL', 'https://geocoder.production-test.invalid')
    // And the development mail server and sender (T188). Nothing here sends mail.
    vi.stubEnv('SMTP_HOST', 'smtp.production-test.invalid')
    vi.stubEnv('MAIL_FROM', 'Poopal <no-reply@production-test.invalid>')
    try {
      const { buildApp: buildForProduction } = await import('../../src/app')
      const res = await buildForProduction().request('http://localhost/dev/reset-suggestions', {
        method: 'POST',
      })
      expect(res.status).toBe(404)
    } finally {
      vi.unstubAllEnvs()
      vi.resetModules()
    }
  })
})
