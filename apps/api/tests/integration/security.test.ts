// The security checks from the review (T155): CORS, response headers, rate limits on the sign-in routes, and that
// every admin route is covered by a role test (FR-029; SC-018).
import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'
import { buildApp } from '../../src/app'
import { createAuth, RATE_LIMIT_RULES } from '../../src/auth/auth'
import { config } from '../../src/lib/config'
import { call, json, ORIGIN, signUp } from '../helpers'

const app = buildApp()
const OUTSIDE = 'https://evil.example'

describe('CORS lets in only the configured origins', () => {
  test('an allowed origin is echoed back, with the headers the app needs', async () => {
    const res = await call(app, '/v1/locations/nearby?lat=14.6&lng=121', {
      headers: { origin: ORIGIN },
    })
    expect(res.headers.get('access-control-allow-origin')).toBe(ORIGIN)
  })

  test('every configured origin works, and the Tauri ones are among them', async () => {
    expect(config.allowedOrigins).toEqual(
      expect.arrayContaining(['http://localhost:1420', 'tauri://localhost']),
    )
    for (const origin of config.allowedOrigins) {
      const res = await call(app, '/v1/locations/nearby?lat=14.6&lng=121', { headers: { origin } })
      expect(res.headers.get('access-control-allow-origin'), origin).toBe(origin)
    }
  })

  test('another site gets no permission, never a wildcard', async () => {
    const res = await call(app, '/v1/locations/nearby?lat=14.6&lng=121', {
      headers: { origin: OUTSIDE },
    })
    expect(res.headers.get('access-control-allow-origin')).toBeNull()
  })

  test('a preflight from another site is not approved', async () => {
    const res = await call(app, '/v1/activity', {
      method: 'OPTIONS',
      headers: {
        origin: OUTSIDE,
        'access-control-request-method': 'POST',
        'access-control-request-headers': 'authorization,content-type',
      },
    })
    expect(res.headers.get('access-control-allow-origin')).toBeNull()
  })

  test('credentials are never allowed across origins, since the app uses a bearer token', async () => {
    const res = await call(app, '/v1/locations/nearby?lat=14.6&lng=121', {
      headers: { origin: ORIGIN },
    })
    expect(res.headers.get('access-control-allow-credentials')).toBeNull()
  })

  test('sign-in from another site is refused by the auth layer as well', async () => {
    const res = await call(
      app,
      '/api/auth/sign-in/email',
      json({ email: 'a@b.test', password: 'whatever-123' }, { origin: OUTSIDE }),
    )
    expect(res.status).toBeGreaterThanOrEqual(400)
    expect(res.headers.get('access-control-allow-origin')).toBeNull()
  })
})

describe('response headers', () => {
  test.each(['/v1/locations/nearby?lat=14.6&lng=121', '/reset-password?token=abc', '/v1/me'])(
    '%s asks browsers not to sniff the type or be framed',
    async (path) => {
      const res = await call(app, path)
      expect(res.headers.get('x-content-type-options')).toBe('nosniff')
      expect(res.headers.get('x-frame-options')).toMatch(/^(SAMEORIGIN|DENY)$/)
      expect(res.headers.get('referrer-policy')).toBeTruthy()
    },
  )

  test('does not announce what it runs on', async () => {
    const res = await call(app, '/v1/locations/nearby?lat=14.6&lng=121')
    expect(res.headers.get('x-powered-by')).toBeNull()
    expect(res.headers.get('server')).toBeNull()
  })
})

describe('rate limits on the routes that take a password or send an email', () => {
  const limited = createAuth({ rateLimit: { enabled: true } })
  const post = (path: string, body: unknown, ip: string) =>
    limited.handler(
      new Request(`${config.baseUrl}/api/auth${path}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: ORIGIN, 'x-forwarded-for': ip },
        body: JSON.stringify(body),
      }),
    )

  test('the rules name every route that takes a password or sends an email', () => {
    for (const path of [
      '/sign-in/email',
      '/sign-up/email',
      '/request-password-reset',
      '/reset-password',
      '/change-password',
      '/delete-user',
    ]) {
      expect(RATE_LIMIT_RULES[path], path).toBeTruthy()
      expect(RATE_LIMIT_RULES[path]!.max, path).toBeLessThanOrEqual(10)
    }
  })

  test('guessing passwords is stopped after a few tries a minute, from one address', async () => {
    const statuses: number[] = []
    for (let n = 0; n < RATE_LIMIT_RULES['/sign-in/email']!.max + 3; n += 1)
      statuses.push(
        (
          await post(
            '/sign-in/email',
            { email: 'nobody@poopal.test', password: 'guess-1234' },
            '203.0.113.10',
          )
        ).status,
      )
    expect(statuses.slice(0, RATE_LIMIT_RULES['/sign-in/email']!.max)).not.toContain(429)
    expect(statuses.at(-1)).toBe(429)
  })

  test('mail cannot be flooded through the reset request', async () => {
    const statuses: number[] = []
    for (let n = 0; n < RATE_LIMIT_RULES['/request-password-reset']!.max + 2; n += 1)
      statuses.push(
        (await post('/request-password-reset', { email: 'nobody@poopal.test' }, '203.0.113.11'))
          .status,
      )
    expect(statuses.at(-1)).toBe(429)
    expect(statuses[0]).not.toBe(429)
  })

  test('one address being limited does not block another', async () => {
    for (let n = 0; n < RATE_LIMIT_RULES['/sign-in/email']!.max + 2; n += 1)
      await post(
        '/sign-in/email',
        { email: 'x@poopal.test', password: 'guess-1234' },
        '203.0.113.20',
      )
    const other = await post(
      '/sign-in/email',
      { email: 'x@poopal.test', password: 'guess-1234' },
      '203.0.113.21',
    )
    expect(other.status).not.toBe(429)
  })

  test('the limited answer says when to try again', async () => {
    let last: Response | undefined
    for (let n = 0; n < RATE_LIMIT_RULES['/sign-in/email']!.max + 2; n += 1)
      last = await post(
        '/sign-in/email',
        { email: 'y@poopal.test', password: 'guess-1234' },
        '203.0.113.30',
      )
    expect(last!.status).toBe(429)
    expect(last!.headers.get('x-retry-after')).toBeTruthy()
  })

  test('is on by default in production and off in development, so tests and local work are not slowed', () => {
    expect(config.rateLimit.enabled).toBe(config.nodeEnv === 'production')
  })
})

describe('every admin route has a role test (SC-018)', () => {
  const dir = fileURLToPath(new URL('../../src/routes/', import.meta.url))
  const guard = readFileSync(
    fileURLToPath(new URL('./role-guard.test.ts', import.meta.url)),
    'utf8',
  )

  /** The paths of every route declared with the admin guard, read from the route files. */
  function adminPaths() {
    const found: string[] = []
    for (const file of readdirSync(dir).filter((f) => /\.tsx?$/.test(f))) {
      const source = readFileSync(`${dir}${file}`, 'utf8')
      for (const block of source.split('createRoute(').slice(1)) {
        const head = block.slice(0, block.indexOf('responses'))
        if (!head.includes('requireAdmin')) continue
        found.push(head.match(/path:\s*'([^']+)'/)![1]!)
      }
    }
    return found
  }

  test('finds the admin routes it is meant to guard', () => {
    expect(adminPaths().length).toBeGreaterThanOrEqual(4)
  })

  test.each(adminPaths())('%s is in the role guard test', (path) => {
    const pattern = path.replace(/\{[^}]+\}/g, '${').split('${')[0]!
    expect(guard, path).toContain(pattern)
  })

  test('a regular user is refused by every one of them, even with a valid session', async () => {
    const user = await signUp(app)
    for (const path of adminPaths().filter((p) => !p.includes('{'))) {
      const res = await call(app, `${path}?granularity=day`, {
        headers: { authorization: `Bearer ${user.token}` },
      })
      expect(res.status, path).toBe(403)
    }
  })
})
