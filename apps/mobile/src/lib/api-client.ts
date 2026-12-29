import { ErrorSchema, type ErrorCode } from '@poopal/shared'
import type { TokenStorage } from './token-storage'

/** The API answered with an error. `code` is one of the stable codes in contracts/openapi.yaml. */
export class ApiError extends Error {
  constructor(
    readonly code: ErrorCode | 'unknown',
    readonly status: number,
    message: string,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

/** The request never got an answer: offline, or the server is unreachable. */
export class NetworkError extends Error {
  constructor(message = 'Could not reach the server') {
    super(message)
    this.name = 'NetworkError'
  }
}

export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>

export interface ApiClientOptions {
  baseUrl: string
  tokenStorage: TokenStorage
  fetchImpl?: FetchLike
  /** Called after a 401, once the stale token is cleared. */
  onUnauthorized?: () => void
}

export function createApiClient(options: ApiClientOptions) {
  const doFetch: FetchLike = options.fetchImpl ?? ((url, init) => fetch(url, init))

  async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const headers = new Headers()
    const token = await options.tokenStorage.get()
    if (token) headers.set('authorization', `Bearer ${token}`)
    if (body !== undefined) headers.set('content-type', 'application/json')

    let response: Response
    try {
      response = await doFetch(options.baseUrl + path, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
      })
    } catch {
      throw new NetworkError()
    }

    if (response.status === 204) return undefined as T
    const payload: unknown = await response.json().catch(() => null)
    if (response.ok) return payload as T

    if (response.status === 401) {
      await options.tokenStorage.clear()
      options.onUnauthorized?.()
    }
    const parsed = ErrorSchema.safeParse(payload)
    throw parsed.success
      ? new ApiError(parsed.data.code, response.status, parsed.data.message)
      : new ApiError('unknown', response.status, `Request failed with status ${response.status}`)
  }

  return {
    get: <T>(path: string) => request<T>('GET', path),
    post: <T>(path: string, body?: unknown) => request<T>('POST', path, body),
    put: <T>(path: string, body?: unknown) => request<T>('PUT', path, body),
    patch: <T>(path: string, body?: unknown) => request<T>('PATCH', path, body),
    delete: <T>(path: string) => request<T>('DELETE', path),
  }
}

export type ApiClient = ReturnType<typeof createApiClient>
