// Deleting an account (US9 scenarios 11 to 14; FR-075; SC-019).
import { afterAll, describe, expect, test } from 'vitest'
import { buildApp } from '../../src/app'
import { sql } from '../../src/db/client'
import { bearer, call, json, rand, signUp } from '../helpers'

const app = buildApp({ analyticsTtlMs: 0 })
const TAG = `deletion-${rand()}`
const made: string[] = []

afterAll(async () => {
  await sql`delete from poop_entry where location_id in (select id from toilet_location where address_text like ${TAG + '%'})`
  await sql`delete from toilet_location where address_text like ${TAG + '%'}`
  if (made.length) await sql`delete from "user" where id in ${sql(made)}`
})

async function person(email?: string) {
  const u = await signUp(app, email)
  made.push(u.user!.id)
  return { id: u.user!.id, token: u.token!, email: u.email, password: u.password }
}
const remove = (token: string | null, password?: string) =>
  call(
    app,
    '/api/auth/delete-user',
    json(password === undefined ? {} : { password }, token ? bearer(token) : {}),
  )
const exists = async (id: string) => (await sql`select 1 from "user" where id = ${id}`).length === 1
const count = async (query: PromiseLike<Record<string, unknown>[]>) => Number((await query)[0]?.n)

async function location(by: string, label: string, status = 'approved') {
  const [row] = await sql`insert into toilet_location
      (geom, address_text, status, decided_at, submitted_by, decided_by)
    values (ST_SetSRID(ST_MakePoint(-154.5, -34.5), 4326)::geography, ${`${TAG} ${label}`}, ${status},
      ${status === 'pending' ? null : new Date().toISOString()}, ${by}, ${status === 'pending' ? null : by})
    returning id`
  return row!.id as string
}
const entry = (userId: string, locationId: string | null) =>
  sql`insert into poop_entry (id, user_id, logged_at, place_kind, location_id)
    values (${crypto.randomUUID()}, ${userId}, now(), ${locationId ? 'location' : 'home'}, ${locationId})`
const details = async (id: string) =>
  (await (await call(app, `/v1/locations/${id}`)).json()) as { enteredHereCount: number }

describe('who may delete, and with what (scenario 11)', () => {
  test('signed out is 401', async () => {
    expect((await remove(null, 'whatever-123')).status).toBe(401)
  })

  test('the password is required: without it, or with a wrong one, nothing is removed', async () => {
    const me = await person()
    await entry(me.id, null)
    for (const password of [undefined, '', 'not-my-password-1']) {
      const res = await remove(me.token, password)
      expect(res.status, String(password)).toBeGreaterThanOrEqual(400)
      expect(res.status).toBeLessThan(500)
    }
    expect(await exists(me.id)).toBe(true)
    expect(
      await count(sql`select count(*)::int as n from poop_entry where user_id = ${me.id}`),
    ).toBe(1)
    // Still signed in.
    expect((await call(app, '/v1/me', { headers: bearer(me.token) })).status).toBe(200)
  })

  test('an admin is refused with 403, and the account stays', async () => {
    const boss = await person()
    await sql`update "user" set role = 'admin' where id = ${boss.id}`
    const res = await remove(boss.token, boss.password)
    expect(res.status).toBe(403)
    expect(await exists(boss.id)).toBe(true)
    expect((await call(app, '/v1/me', { headers: bearer(boss.token) })).status).toBe(200)
  })
})

describe('what is removed (scenario 12)', () => {
  test('the account, with its entries, activity, sessions, and sign-in details', async () => {
    const me = await person()
    await entry(me.id, null)
    await entry(me.id, null)
    await sql`insert into activity_record (user_id, day) values (${me.id}, current_date)`
    const res = await remove(me.token, me.password)
    expect(res.status).toBe(200)
    expect(await exists(me.id)).toBe(false)
    for (const table of ['poop_entry', 'activity_record']) {
      expect(
        await count(sql`select count(*)::int as n from ${sql(table)} where user_id = ${me.id}`),
      ).toBe(0)
    }
    expect(await count(sql`select count(*)::int as n from session where user_id = ${me.id}`)).toBe(
      0,
    )
    expect(await count(sql`select count(*)::int as n from account where user_id = ${me.id}`)).toBe(
      0,
    )
  })

  test('the person is signed out everywhere: their token stops working', async () => {
    const me = await person()
    // A second sign-in, as on another device.
    const second = await call(
      app,
      '/api/auth/sign-in/email',
      json({ email: me.email, password: me.password }),
    )
    const otherToken = second.headers.get('set-auth-token')!
    expect((await call(app, '/v1/me', { headers: bearer(otherToken) })).status).toBe(200)
    await remove(me.token, me.password)
    expect((await call(app, '/v1/me', { headers: bearer(me.token) })).status).toBe(401)
    expect((await call(app, '/v1/me', { headers: bearer(otherToken) })).status).toBe(401)
    expect(
      (await call(app, '/api/auth/sign-in/email', json({ email: me.email, password: me.password })))
        .status,
    ).toBeGreaterThanOrEqual(400)
  })

  test('their personal details are gone from every table, not just the user row', async () => {
    const me = await person()
    await remove(me.token, me.password)
    for (const table of ['user', 'account', 'session', 'verification']) {
      const rows = await sql`select count(*)::int as n from ${sql(table)} where ${
        table === 'user' ? sql`email` : table === 'verification' ? sql`identifier` : sql`id`
      } = ${table === 'user' || table === 'verification' ? me.email : '-'}`
      expect(Number(rows[0]?.n), table).toBe(0)
    }
  })

  test('the locations they suggested stay, in the same state, with no name attached', async () => {
    const me = await person()
    const approved = await location(me.id, 'approved')
    const pending = await location(me.id, 'pending', 'pending')
    await remove(me.token, me.password)
    const rows =
      await sql`select id, status, submitted_by, decided_by from toilet_location where id in ${sql([approved, pending])}`
    expect(rows).toHaveLength(2)
    for (const row of rows) {
      expect(row.submitted_by).toBeNull()
      expect(row.decided_by).toBeNull()
    }
    expect(rows.find((r) => r.id === approved)!.status).toBe('approved')
    expect(rows.find((r) => r.id === pending)!.status).toBe('pending')
    // Still on the map for everyone.
    const nearby = (await (
      await call(app, '/v1/locations?bbox=-154.6,-34.6,-154.4,-34.4')
    ).json()) as {
      items: { id: string }[]
    }
    expect(nearby.items.some((i) => i.id === approved)).toBe(true)
  })

  test('a deleted person’s suggestion shows no one as its submitter in the details an admin sees', async () => {
    const me = await person()
    const id = await location(me.id, 'details')
    await remove(me.token, me.password)
    const res = await call(app, `/v1/locations/${id}`)
    expect(res.status).toBe(200)
    const body = await res.text()
    expect(body).not.toContain(me.id)
    expect(body).not.toContain(me.email)
  })

  test('the pictures of a place they suggested stay with it', async () => {
    const me = await person()
    const id = await location(me.id, 'pictures')
    await sql`insert into photo (location_id, uploader_id, storage_key, content_type, size_bytes, position)
      values (${id}, ${me.id}, ${`photos/${TAG}-${rand()}.png`}, 'image/png', 10, 0)`
    await remove(me.token, me.password)
    const left = await sql`select uploader_id from photo where location_id = ${id}`
    expect(left).toHaveLength(1)
    expect(left[0]?.uploader_id).toBeNull()
  })

  test('entered here numbers drop by one, and other people’s entries are untouched', async () => {
    const [a, b] = [await person(), await person()]
    const place = await location(b.id, 'entered')
    await entry(a.id, place)
    await entry(a.id, place)
    await entry(b.id, place)
    expect((await details(place)).enteredHereCount).toBe(2)
    await remove(a.token, a.password)
    expect((await details(place)).enteredHereCount).toBe(1)
    expect(
      await count(sql`select count(*)::int as n from poop_entry where user_id = ${b.id}`),
    ).toBe(1)
  })

  test('removes the counts of a person from the admin figures too', async () => {
    const boss = await person()
    await sql`update "user" set role = 'admin' where id = ${boss.id}`
    const me = await person()
    await sql`insert into activity_record (user_id, day) values (${me.id}, current_date)`
    const summary = async () =>
      (await (
        await call(app, '/v1/admin/analytics/summary', { headers: bearer(boss.token) })
      ).json()) as { activeUsersToday: number; newUsersToday: number }
    const before = await summary()
    await remove(me.token, me.password)
    const after = await summary()
    expect(after.activeUsersToday).toBe(before.activeUsersToday - 1)
    expect(after.newUsersToday).toBe(before.newUsersToday - 1)
  })
})

describe('signing up again with the same email (scenario 14)', () => {
  test('makes a new, empty account', async () => {
    const first = await person()
    const place = await location(first.id, 'again')
    await entry(first.id, place)
    await remove(first.token, first.password)
    const again = await signUp(app, first.email, 'a-brand-new-password-1')
    expect(again.res.status).toBe(200)
    made.push(again.user!.id)
    expect(again.user!.id).not.toBe(first.id)
    expect(
      await count(sql`select count(*)::int as n from poop_entry where user_id = ${again.user!.id}`),
    ).toBe(0)
    const me = (await (await call(app, '/v1/me', { headers: bearer(again.token) })).json()) as {
      id: string
      role: string
      suggestions: { pending: number }
    }
    expect(me.role).toBe('user')
    expect(me.suggestions.pending).toBe(0)
    // The new account does not inherit the old one's locations.
    expect(
      await count(
        sql`select count(*)::int as n from toilet_location where submitted_by = ${again.user!.id}`,
      ),
    ).toBe(0)
  })

  test('the old password does not work for the new account', async () => {
    const first = await person()
    await remove(first.token, first.password)
    const again = await signUp(app, first.email, 'a-brand-new-password-2')
    made.push(again.user!.id)
    const old = await call(
      app,
      '/api/auth/sign-in/email',
      json({ email: first.email, password: first.password }),
    )
    expect(old.status).toBeGreaterThanOrEqual(400)
  })
})
