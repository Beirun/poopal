import { loadConfig } from '../src/lib/config'

const config = loadConfig(process.env)

export const ORIGIN = 'http://localhost:1420'
export const MAILPIT = 'http://localhost:8025/api/v1'
export const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))
export const rand = () => crypto.randomUUID().slice(0, 8)

type Requestable = { request: (input: string, init?: RequestInit) => Response | Promise<Response> }

export const json = (body: unknown, headers: Record<string, string> = {}): RequestInit => ({
  method: 'POST',
  headers: { 'content-type': 'application/json', origin: ORIGIN, ...headers },
  body: JSON.stringify(body),
})

export const call = (app: Requestable, path: string, init?: RequestInit) =>
  app.request(config.baseUrl + path, init)

export const bearer = (token: string | null | undefined) => ({ authorization: `Bearer ${token}` })

/** The personal details and the policy agreement every sign-up needs (FR-072a, FR-072b). */
export const SIGN_UP_DETAILS = {
  firstName: 'Test',
  lastName: 'User',
  gender: 'female',
  birthdate: '1995-05-17',
  acceptTerms: true,
}

export async function signUp(
  app: Requestable,
  email = `u-${rand()}@poopal.test`,
  password = 'poopal-test-1234',
) {
  const res = await call(
    app,
    '/api/auth/sign-up/email',
    json({ email, password, name: 'Test User', ...SIGN_UP_DETAILS }),
  )
  const body = (await res.json()) as { user?: { id: string; role?: string; email: string } }
  return { res, token: res.headers.get('set-auth-token'), user: body.user, email, password }
}

export async function clearMailbox() {
  await fetch(`${MAILPIT}/messages`, { method: 'DELETE' })
}

/** The text of the first email sent to an address, or null if none arrives in time. */
export async function waitForMail(to: string, timeoutMs = 8000) {
  const end = Date.now() + timeoutMs
  while (Date.now() < end) {
    const list = (await (await fetch(`${MAILPIT}/messages`)).json()) as {
      messages: { ID: string; To: { Address: string }[] }[]
    }
    const hit = list.messages.find((m) => m.To.some((t) => t.Address === to))
    if (hit)
      return ((await (await fetch(`${MAILPIT}/message/${hit.ID}`)).json()) as { Text: string }).Text
    await sleep(200)
  }
  return null
}
