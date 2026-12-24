// Every admin route refuses anyone who is not an admin, on the server (SC-018; FR-029).
import { describe, expect, test } from 'vitest'
import { buildApp } from '../../src/app'
import { sql } from '../../src/db/client'
import { violations } from '../contract/support'
import { bearer, call, signUp } from '../helpers'

const app = buildApp()

/** The admin routes that exist so far. Each new one is added here when it is built. */
const ADMIN_ROUTES: { method: 'GET' | 'POST'; path: string; body?: unknown; name: string }[] = [
  {
    name: 'decide a suggestion',
    method: 'POST',
    path: `/v1/locations/${crypto.randomUUID()}/decision`,
    body: { decision: 'approve' },
  },
  { name: 'read the usage summary', method: 'GET', path: '/v1/admin/analytics/summary' },
  {
    name: 'read the registered users series',
    method: 'GET',
    path: '/v1/admin/analytics/registered-users?granularity=day',
  },
  {
    name: 'read the active users series',
    method: 'GET',
    path: '/v1/admin/analytics/active-users?granularity=day',
  },
]

const send = (route: (typeof ADMIN_ROUTES)[number], token?: string | null) =>
  call(app, route.path, {
    method: route.method,
    headers: {
      ...(route.body ? { 'content-type': 'application/json' } : {}),
      ...(token ? bearer(token) : {}),
    },
    body: route.body ? JSON.stringify(route.body) : undefined,
  })

describe.each(ADMIN_ROUTES)('$name', (route) => {
  test('is refused with 401 when signed out', async () => {
    const res = await send(route)
    expect(res.status).toBe(401)
    expect(violations(route.method, route.path, 401, await res.json())).toBeNull()
  })

  test('is refused with 403 for a regular user', async () => {
    const user = await signUp(app)
    const res = await send(route, user.token)
    expect(res.status).toBe(403)
    expect((await res.json()).code).toBe('forbidden')
  })

  test('is refused with 401 for a token that is not valid', async () => {
    expect((await send(route, 'not-a-token')).status).toBe(401)
  })

  test('is let through for an admin (so a refusal above is about the role, not the route)', async () => {
    const admin = await signUp(app)
    await sql`update "user" set role = 'admin' where id = ${admin.user!.id}`
    const res = await send(route, admin.token)
    expect([401, 403]).not.toContain(res.status)
  })
})
