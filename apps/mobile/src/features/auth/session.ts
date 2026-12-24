import type { Me, Role } from '@poopal/shared'
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { NetworkError } from '@/lib/api-client'
import { services } from '@/lib/services'

export interface SessionUser {
  id: string
  name: string
  email: string
  role: Role
}

export type AuthOutcome = { ok: true } | { ok: false; message: string }

const PROFILE_KEY = 'poopal.profile'

// The last known profile lets the app start signed in when there is no network.
const readProfile = (): SessionUser | null => {
  try {
    const raw = localStorage.getItem(PROFILE_KEY)
    return raw ? (JSON.parse(raw) as SessionUser) : null
  } catch {
    return null
  }
}
const writeProfile = (user: SessionUser | null) => {
  try {
    if (user) localStorage.setItem(PROFILE_KEY, JSON.stringify(user))
    else localStorage.removeItem(PROFILE_KEY)
  } catch {
    // Storage can be unavailable. The profile is then fetched again next time.
  }
}

type AuthError = { message?: string; status?: number; code?: string }

function friendly(error: AuthError): string {
  if (error.code === 'USER_ALREADY_EXISTS' || /already exists/i.test(error.message ?? '')) {
    return 'An account with that email already exists.'
  }
  if (error.status === 401 || /invalid/i.test(error.message ?? ''))
    return 'Wrong email or password.'
  if (error.status === 0 || error.status === undefined)
    return 'Could not reach the server. Check your connection.'
  return error.message ?? 'Something went wrong. Try again.'
}

export const useSessionStore = defineStore('session', () => {
  const user = ref<SessionUser | null>(null)
  const suggestions = ref<Me['suggestions']>({ pending: 0, limit: 5 })
  /** False until the saved session has been checked once at startup. */
  const ready = ref(false)

  const isSignedIn = computed(() => user.value !== null)
  const isAdmin = computed(() => user.value?.role === 'admin')
  /** At the limit of suggestions waiting for review. Never true for an admin or for someone signed out (FR-038). */
  const atSuggestionLimit = computed(() => {
    const { pending, limit } = suggestions.value
    return isSignedIn.value && !isAdmin.value && limit !== null && pending >= limit
  })

  async function loadProfile() {
    const me = await services().api.get<Me>('/v1/me')
    user.value = { id: me.id, name: me.name, email: me.email, role: me.role }
    suggestions.value = me.suggestions
    writeProfile(user.value)
  }

  /**
   * Takes a quota from a live event or from the server. A payload that is not what it should be is ignored,
   * so a bad event cannot change what the add button does.
   */
  function applyQuota(quota: unknown) {
    if (typeof quota !== 'object' || quota === null) return
    const { pending, limit } = quota as { pending?: unknown; limit?: unknown }
    const validPending = typeof pending === 'number' && Number.isInteger(pending) && pending >= 0
    const validLimit = limit === null || (typeof limit === 'number' && Number.isInteger(limit))
    if (validPending && validLimit) suggestions.value = { pending, limit }
  }

  async function restore() {
    try {
      if (await services().tokenStorage.get()) {
        try {
          await loadProfile()
        } catch (error) {
          // No network: keep the last known profile. A rejected token was already cleared by the client.
          if (error instanceof NetworkError || (error as Error).name === 'NetworkError')
            user.value = readProfile()
          else user.value = null
        }
      }
    } finally {
      ready.value = true
    }
  }

  async function signIn(email: string, password: string): Promise<AuthOutcome> {
    const result = await services().auth.signIn.email({ email, password })
    if (result.error) return { ok: false, message: friendly(result.error) }
    await loadProfile()
    return { ok: true }
  }

  async function signUp(name: string, email: string, password: string): Promise<AuthOutcome> {
    const result = await services().auth.signUp.email({ name, email, password })
    if (result.error) return { ok: false, message: friendly(result.error) }
    await loadProfile()
    return { ok: true }
  }

  async function signOut() {
    await services()
      .auth.signOut()
      .catch(() => undefined)
    await services().tokenStorage.clear()
    writeProfile(null)
    user.value = null
  }

  return {
    user,
    suggestions,
    ready,
    isSignedIn,
    isAdmin,
    atSuggestionLimit,
    applyQuota,
    restore,
    signIn,
    signUp,
    signOut,
    loadProfile,
  }
})
