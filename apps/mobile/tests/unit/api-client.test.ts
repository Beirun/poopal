// @vitest-environment node
import { describe, expect, test, vi } from 'vitest'
import { ApiError, createApiClient, NetworkError } from '../../src/lib/api-client'
import { createAuthClient } from '../../src/lib/auth-client'
import { createMemoryTokenStorage } from '../../src/lib/token-storage'

const jsonResponse = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  })

describe('the API client', () => {
  test('sends the bearer token when signed in and none when signed out', async () => {
    const seen: Headers[] = []
    const fetchImpl = vi.fn(async (_url: string, init?: RequestInit) => {
      seen.push(new Headers(init?.headers))
      return jsonResponse({ ok: true })
    })
    const tokens = createMemoryTokenStorage()
    const client = createApiClient({ baseUrl: 'http://api.test', tokenStorage: tokens, fetchImpl })

    await client.get('/v1/ping')
    expect(seen[0]?.get('authorization')).toBeNull()

    await tokens.set('abc')
    await client.get('/v1/ping')
    expect(seen[1]?.get('authorization')).toBe('Bearer abc')
    expect(fetchImpl.mock.calls[1]?.[0]).toBe('http://api.test/v1/ping')
  })

  test('sends JSON bodies with a content type', async () => {
    const fetchImpl = vi.fn(async (_url: string, _init?: RequestInit) => jsonResponse({ id: 1 }))
    const client = createApiClient({
      baseUrl: 'http://api.test',
      tokenStorage: createMemoryTokenStorage(),
      fetchImpl,
    })
    await client.put('/v1/entries/1', { loggedAt: 'x' })
    const init = fetchImpl.mock.calls[0]?.[1] as RequestInit
    expect(init.method).toBe('PUT')
    expect(new Headers(init.headers).get('content-type')).toBe('application/json')
    expect(init.body).toBe(JSON.stringify({ loggedAt: 'x' }))
  })

  test('turns an error body into an ApiError with the stable code', async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({ code: 'suggestion_limit_reached', message: 'Too many' }, 409),
    )
    const client = createApiClient({
      baseUrl: 'http://api.test',
      tokenStorage: createMemoryTokenStorage(),
      fetchImpl,
    })
    const error = await client.post('/v1/locations', {}).catch((e) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ code: 'suggestion_limit_reached', status: 409 })
  })

  test('a 401 clears the token and tells the app to sign in again', async () => {
    const tokens = createMemoryTokenStorage()
    await tokens.set('stale')
    const onUnauthorized = vi.fn()
    const fetchImpl = vi.fn(async () =>
      jsonResponse({ code: 'unauthenticated', message: 'Sign in' }, 401),
    )
    const client = createApiClient({
      baseUrl: 'http://api.test',
      tokenStorage: tokens,
      fetchImpl,
      onUnauthorized,
    })
    await client.get('/v1/me').catch(() => {})
    expect(await tokens.get()).toBeNull()
    expect(onUnauthorized).toHaveBeenCalledTimes(1)
  })

  test('a failed connection is a NetworkError, so callers can fall back to local data', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError('Failed to fetch')
    })
    const client = createApiClient({
      baseUrl: 'http://api.test',
      tokenStorage: createMemoryTokenStorage(),
      fetchImpl,
    })
    expect(await client.get('/v1/me').catch((e) => e)).toBeInstanceOf(NetworkError)
  })
})

describe('the auth client', () => {
  test('sends no cookies, because the app signs requests with a bearer token (the server does not allow credentials)', async () => {
    const seen: (RequestCredentials | undefined)[] = []
    const fetchImpl = vi.fn(async (_input: unknown, init?: RequestInit) => {
      seen.push(init?.credentials)
      return jsonResponse({ user: { id: 'u1', email: 'a@b.test', name: 'A' }, token: 't' })
    })
    const client = createAuthClient({
      baseUrl: 'http://api.test',
      tokenStorage: createMemoryTokenStorage(),
      fetchImpl: fetchImpl as unknown as typeof fetch,
    })
    await client.signIn.email({ email: 'a@b.test', password: 'password-123' })
    expect(seen).toEqual(['omit'])
  })

  test('saves the token that sign-in returns in the set-auth-token header', async () => {
    const tokens = createMemoryTokenStorage()
    const fetchImpl = vi.fn(async () =>
      jsonResponse({ user: { id: 'u1', email: 'a@b.test', name: 'A' }, token: 't' }, 200, {
        'set-auth-token': 'new-token',
      }),
    )
    const client = createAuthClient({
      baseUrl: 'http://api.test',
      tokenStorage: tokens,
      fetchImpl: fetchImpl as unknown as typeof fetch,
    })
    await client.signIn.email({ email: 'a@b.test', password: 'password-123' })
    expect(await tokens.get()).toBe('new-token')
  })
})
