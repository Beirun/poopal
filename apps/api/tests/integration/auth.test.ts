// Better Auth inside the Hono app: FR-028, FR-029, FR-072 to FR-075.
import { Hono } from 'hono'
import { beforeAll, describe, expect, test } from 'vitest'
import { buildApp } from '../../src/app'
import { optionalUser, requireAdmin, requireUser } from '../../src/auth/roles'
import { sql } from '../../src/db/client'
import { bearer, call, clearMailbox, json, ORIGIN, rand, signUp, waitForMail } from '../helpers'

const app = buildApp()

// A small app with one route per middleware, since the real admin routes arrive in later stories.
const guarded = new Hono()
  .get('/user', requireUser, (c) => c.json({ ok: true }))
  .get('/admin', requireAdmin, (c) => c.json({ ok: true }))
  .get('/optional', optionalUser, (c) => c.json({ signedIn: c.get('user') !== undefined }))

beforeAll(clearMailbox)

describe('sign-up and sign-in', () => {
  test('sign-up creates a regular user and returns a bearer token', async () => {
    const { res, token, user } = await signUp(app)
    expect(res.status).toBe(200)
    expect(token).toBeTruthy()
    expect(user?.role).toBe('user')
  })

  test('a request cannot choose its own role (FR-028)', async () => {
    const email = `evil-${rand()}@poopal.test`
    await call(
      app,
      '/api/auth/sign-up/email',
      json({ email, password: 'poopal-test-1234', name: 'Evil', role: 'admin' }),
    )
    const rows = await sql`select role from "user" where email = ${email}`
    expect(rows.length === 0 || rows[0]?.role === 'user').toBe(true)
  })

  test('sign-in returns a bearer token', async () => {
    const { email, password } = await signUp(app)
    const res = await call(app, '/api/auth/sign-in/email', json({ email, password }))
    expect(res.status).toBe(200)
    expect(res.headers.get('set-auth-token')).toBeTruthy()
  })
})

describe('roles (FR-029)', () => {
  test('401 without a token, 200 with one', async () => {
    const { token } = await signUp(app)
    expect((await call(app, '/v1/me')).status).toBe(401)
    expect((await call(app, '/v1/me', { headers: bearer(token) })).status).toBe(200)
  })

  test('requireAdmin: 401 signed out, 403 for a regular user, 200 for an admin', async () => {
    const { token, user } = await signUp(app)
    expect((await guarded.request('/admin')).status).toBe(401)
    expect((await guarded.request('/admin', { headers: bearer(token) })).status).toBe(403)
    await sql`update "user" set role = 'admin' where id = ${user!.id}`
    expect((await guarded.request('/admin', { headers: bearer(token) })).status).toBe(200)
  })

  test('requireUser rejects signed-out callers', async () => {
    expect((await guarded.request('/user')).status).toBe(401)
  })

  test('optionalUser works with and without a token', async () => {
    const { token } = await signUp(app)
    expect(await (await guarded.request('/optional')).json()).toEqual({ signedIn: false })
    expect(await (await guarded.request('/optional', { headers: bearer(token) })).json()).toEqual({
      signedIn: true,
    })
  })
})

describe('CORS', () => {
  const preflight = (origin: string) =>
    call(app, '/v1/me', {
      method: 'OPTIONS',
      headers: {
        origin,
        'access-control-request-method': 'GET',
        'access-control-request-headers': 'authorization',
      },
    })

  test('an allowed origin passes the preflight', async () => {
    const res = await preflight(ORIGIN)
    expect(res.headers.get('access-control-allow-origin')).toBe(ORIGIN)
  })

  test('the Tauri webview origin passes the preflight', async () => {
    const res = await preflight('tauri://localhost')
    expect(res.headers.get('access-control-allow-origin')).toBe('tauri://localhost')
  })

  test('a disallowed origin is refused', async () => {
    const res = await preflight('http://evil.test')
    expect(res.headers.get('access-control-allow-origin')).toBeNull()
  })

  test('the browser may send PATCH, which Personal Info uses to save (FR-074a)', async () => {
    const res = await call(app, '/v1/me/profile', {
      method: 'OPTIONS',
      headers: {
        origin: ORIGIN,
        'access-control-request-method': 'PATCH',
        'access-control-request-headers': 'authorization, content-type',
      },
    })
    expect(res.headers.get('access-control-allow-methods')).toMatch(/PATCH/)
  })
})

describe('password reset (FR-073)', () => {
  const requestReset = (email: string) =>
    call(
      app,
      '/api/auth/request-password-reset',
      json({ email, redirectTo: 'http://localhost:8787/reset' }),
    )

  test('known and unknown emails get the same answer, and mail goes only to the known one', async () => {
    const { email } = await signUp(app)
    const unknown = `nobody-${rand()}@poopal.test`
    const known = await requestReset(email)
    const other = await requestReset(unknown)
    expect(known.status).toBe(other.status)
    expect(await known.text()).toBe(await other.text())
    expect(await waitForMail(email)).toBeTruthy()
    expect(await waitForMail(unknown, 1500)).toBeNull()
  })

  test('the link lives one hour, works once, and the old password stops working', async () => {
    const { email, password } = await signUp(app)
    await requestReset(email)
    const mail = (await waitForMail(email))!
    const token = mail.match(/reset-password\/([^?\s]+)/)?.[1]
    expect(token).toBeTruthy()

    const [row] = await sql`select extract(epoch from (expires_at - created_at))::int as ttl
      from verification order by created_at desc limit 1`
    expect(row?.ttl).toBe(3600)

    const newPassword = 'a-brand-new-pass-5678'
    expect((await call(app, '/api/auth/reset-password', json({ newPassword, token }))).status).toBe(
      200,
    )
    expect((await call(app, '/api/auth/sign-in/email', json({ email, password }))).status).toBe(401)
    expect(
      (await call(app, '/api/auth/sign-in/email', json({ email, password: newPassword }))).status,
    ).toBe(200)
    expect(
      (
        await call(
          app,
          '/api/auth/reset-password',
          json({ newPassword: 'another-pass-9012', token }),
        )
      ).status,
    ).toBeGreaterThanOrEqual(400)
  })
})

describe('account deletion (FR-075)', () => {
  test('a regular user can delete their account, and an admin cannot', async () => {
    const { token, user, password } = await signUp(app)
    await sql`update "user" set role = 'admin' where id = ${user!.id}`
    const blocked = await call(app, '/api/auth/delete-user', json({ password }, bearer(token)))
    expect(blocked.status).toBe(403)
    expect((await sql`select 1 from "user" where id = ${user!.id}`).length).toBe(1)

    await sql`update "user" set role = 'user' where id = ${user!.id}`
    const ok = await call(app, '/api/auth/delete-user', json({ password }, bearer(token)))
    expect(ok.status).toBe(200)
    expect((await sql`select 1 from "user" where id = ${user!.id}`).length).toBe(0)
  })
})
