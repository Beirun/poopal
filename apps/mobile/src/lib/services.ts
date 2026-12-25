// The app's shared services, created once. Tests replace them with fakes through setServices.
import { createApiClient, type ApiClient } from './api-client'
import { createAuthClient, type AuthClient } from './auth-client'
import { createTokenStorage, type TokenStorage } from './token-storage'

export interface Services {
  tokenStorage: TokenStorage
  api: ApiClient
  auth: AuthClient
}

export const API_BASE_URL: string = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8787'

let current: Services | null = null

function createDefaultServices(): Services {
  const tokenStorage = createTokenStorage()
  return {
    tokenStorage,
    api: createApiClient({ baseUrl: API_BASE_URL, tokenStorage }),
    auth: createAuthClient({ baseUrl: API_BASE_URL, tokenStorage }),
  }
}

export const services = (): Services => (current ??= createDefaultServices())

export const setServices = (next: Services | null) => {
  current = next
}
