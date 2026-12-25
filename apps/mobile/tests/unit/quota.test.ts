// @vitest-environment node
// The number of suggestions waiting, and how a live quota.changed event updates it (FR-038).
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { useSessionStore } from '../../src/features/auth/session'
import { invalidateOnEvents } from '../../src/lib/query'

const client = () => ({ invalidateQueries: vi.fn(async () => undefined) }) as never

beforeEach(() => setActivePinia(createPinia()))

describe('session.applyQuota', () => {
  test('replaces the number waiting and the limit', () => {
    const session = useSessionStore()
    session.applyQuota({ pending: 3, limit: 5 })
    expect(session.suggestions).toEqual({ pending: 3, limit: 5 })
  })

  test('accepts a null limit, which is what an admin gets', () => {
    const session = useSessionStore()
    session.applyQuota({ pending: 0, limit: null })
    expect(session.suggestions.limit).toBeNull()
  })

  test.each([
    null,
    undefined,
    'x',
    {},
    { pending: 'a', limit: 5 },
    { pending: -1, limit: 5 },
    { pending: 1.5, limit: 5 },
    { pending: 1, limit: 'z' },
  ])('ignores a payload it cannot trust: %j', (payload) => {
    const session = useSessionStore()
    session.applyQuota({ pending: 2, limit: 5 })
    session.applyQuota(payload as never)
    expect(session.suggestions).toEqual({ pending: 2, limit: 5 })
  })

  test('tells whether the user is at the limit, never for an admin', () => {
    const session = useSessionStore()
    session.user = { id: 'u', name: 'U', email: 'u@poopal.test', role: 'user' }
    session.applyQuota({ pending: 4, limit: 5 })
    expect(session.atSuggestionLimit).toBe(false)
    session.applyQuota({ pending: 5, limit: 5 })
    expect(session.atSuggestionLimit).toBe(true)
    session.user = { id: 'a', name: 'A', email: 'a@poopal.test', role: 'admin' }
    expect(session.atSuggestionLimit).toBe(false)
  })

  test('signed out is not at the limit', () => {
    const session = useSessionStore()
    session.applyQuota({ pending: 5, limit: 5 })
    expect(session.atSuggestionLimit).toBe(false)
  })
})

describe('the live event', () => {
  test('quota.changed hands its payload to the quota handler', () => {
    const onQuotaChanged = vi.fn()
    invalidateOnEvents(client(), undefined, onQuotaChanged).onEvent('quota.changed', {
      pending: 4,
      limit: 5,
    })
    expect(onQuotaChanged).toHaveBeenCalledWith({ pending: 4, limit: 5 })
  })

  test('other events do not touch the quota', () => {
    const onQuotaChanged = vi.fn()
    const handlers = invalidateOnEvents(client(), undefined, onQuotaChanged)
    for (const type of ['location.approved', 'location.submitted', 'entries.changed', 'ping'])
      handlers.onEvent(type, {})
    expect(onQuotaChanged).not.toHaveBeenCalled()
  })

  test('reconnecting asks for the quota again, since an event may have been missed', () => {
    const queryClient = {
      invalidateQueries: vi.fn(async (_filters: { queryKey: unknown }) => undefined),
    }
    invalidateOnEvents(queryClient as never).onReconnect()
    const keys = queryClient.invalidateQueries.mock.calls.map(([arg]) =>
      JSON.stringify((arg as { queryKey: unknown }).queryKey),
    )
    expect(keys).toContain('["me"]')
  })
})
