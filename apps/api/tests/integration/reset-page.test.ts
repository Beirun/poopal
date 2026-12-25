// The API-hosted password reset page: the emailed link ends here (FR-073).
import { beforeAll, describe, expect, test } from 'vitest'
import { buildApp } from '../../src/app'
import { call, clearMailbox, json, signUp, waitForMail } from '../helpers'

const app = buildApp()
const page = (query: string) => call(app, `/reset-password${query}`)

beforeAll(clearMailbox)

describe('GET /reset-password', () => {
  test('renders a form with the token when the link is valid', async () => {
    const res = await page('?token=abc123')
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toContain('text/html')
    const html = await res.text()
    expect(html).toContain('type="password"')
    expect(html).toContain('value="abc123"')
    expect(html).toContain('/api/auth/reset-password')
  })

  test('serves its script as real JavaScript, not as escaped text, so the form can be submitted', async () => {
    const html = await (await page('?token=abc123')).text()
    const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1] ?? ''
    expect(script).toContain("addEventListener('submit'")
    expect(script).not.toMatch(/&#39;|&gt;|&lt;|&quot;|&amp;/)
    // It has to parse, or nothing on the page works.
    expect(() => new Function(script)).not.toThrow()
    const style = html.match(/<style>([\s\S]*?)<\/style>/)?.[1] ?? ''
    expect(style).not.toMatch(/&#39;|&gt;|&lt;|&quot;|&amp;/)
  })

  test('escapes the token so a crafted link cannot inject markup', async () => {
    const html = await (
      await page('?token=' + encodeURIComponent('"><script>alert(1)</script>'))
    ).text()
    expect(html).not.toContain('<script>alert(1)</script>')
  })

  test('says so when the link was used or has expired, and how to get a new one', async () => {
    const html = await (await page('?error=INVALID_TOKEN')).text()
    expect(html).toMatch(/no longer valid/i)
    expect(html).toMatch(/new (reset )?link/i)
    expect(html).not.toContain('type="password"')
  })

  test('says so when there is no token at all', async () => {
    const html = await (await page('')).text()
    expect(html).toMatch(/no longer valid|missing/i)
  })
})

describe('the whole reset flow', () => {
  test('email link, page, new password, and the link stops working afterwards', async () => {
    const { email, password } = await signUp(app)
    const callbackURL = 'http://localhost:8787/reset-password'
    await call(app, '/api/auth/request-password-reset', json({ email, redirectTo: callbackURL }))
    const mail = (await waitForMail(email))!
    const link = mail.match(/https?:\/\/\S+/)?.[0]
    expect(link).toBeTruthy()

    // Clicking the link lands on our page with the token.
    const clicked = await app.request(link!)
    expect(clicked.status).toBeGreaterThanOrEqual(300)
    expect(clicked.status).toBeLessThan(400)
    const location = clicked.headers.get('location')!
    expect(location.startsWith(callbackURL)).toBe(true)
    const token = new URL(location).searchParams.get('token')
    expect(token).toBeTruthy()

    const shown = await app.request(location)
    expect(await shown.text()).toContain(`value="${token}"`)

    // The page's form posts the new password to the auth API.
    const newPassword = 'a-fresh-password-9012'
    expect((await call(app, '/api/auth/reset-password', json({ newPassword, token }))).status).toBe(
      200,
    )
    expect((await call(app, '/api/auth/sign-in/email', json({ email, password }))).status).toBe(401)
    expect(
      (await call(app, '/api/auth/sign-in/email', json({ email, password: newPassword }))).status,
    ).toBe(200)

    // The same link now leads to the error page.
    const again = await app.request(link!)
    const errorLocation = again.headers.get('location')!
    expect(new URL(errorLocation).searchParams.get('error')).toBeTruthy()
    expect(await (await app.request(errorLocation)).text()).toMatch(/no longer valid/i)
  })
})
