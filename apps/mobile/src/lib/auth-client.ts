import { createAuthClient as createBetterAuthClient } from 'better-auth/vue'
import type { TokenStorage } from './token-storage'

/**
 * The Better Auth client. A webview cannot rely on cookies, so the server returns the session token in
 * the `set-auth-token` header and every later call sends it as a bearer token.
 */
export function createAuthClient(options: {
  baseUrl: string
  tokenStorage: TokenStorage
  fetchImpl?: typeof fetch
}) {
  return createBetterAuthClient({
    baseURL: options.baseUrl,
    fetchOptions: {
      customFetchImpl: options.fetchImpl,
      auth: { type: 'Bearer', token: async () => (await options.tokenStorage.get()) ?? '' },
      onSuccess: async (context) => {
        const token = context.response.headers.get('set-auth-token')
        if (token) await options.tokenStorage.set(token)
      },
    },
  })
}

export type AuthClient = ReturnType<typeof createAuthClient>
