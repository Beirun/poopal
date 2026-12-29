import type { Gender, Me, Profile, Role } from '@poopal/shared'
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { NetworkError } from '@/lib/api-client'
import { openLocalDb } from '@/lib/local-db'
import { services } from '@/lib/services'
import { carryOverLocalEntries, purgeAccountData } from '@/lib/sync/session-lifecycle'

export interface SessionUser {
  id: string
  name: string
  email: string
  role: Role
}

export type AuthOutcome = { ok: true } | { ok: false; message: string }

/** What the sign-up form sends (FR-072a, FR-072b). */
export interface SignUpInput {
  name: string
  email: string
  password: string
  firstName: string
  lastName: string
  gender: Gender
  birthdate: string
}

const EMPTY_PROFILE: Profile = {
  firstName: null,
  lastName: null,
  gender: null,
  birthdate: null,
  genderLockedUntil: null,
  birthdateLockedUntil: null,
}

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
  /** The personal details shown in Personal Info (FR-074a). */
  const profile = ref<Profile>({ ...EMPTY_PROFILE })
  /** False until the saved session has been checked once at startup. */
  const ready = ref(false)

  const isSignedIn = computed(() => user.value !== null)
  const isAdmin = computed(() => user.value?.role === 'admin')
  /** At the limit of suggestions waiting for review. Never true for an admin or for someone signed out (FR-038). */
  const atSuggestionLimit = computed(() => {
    const { pending, limit } = suggestions.value
    return isSignedIn.value && !isAdmin.value && limit !== null && pending >= limit
  })

  /**
   * Reads the profile. On a fresh sign-in or sign-up, entries made while signed out are given to the account
   * first, so they are already the user's when the Dashboard switches to them (FR-026). An admin has no
   * personal tracking, so nothing is carried over for one.
   */
  async function loadProfile(options: { carryOver?: boolean } = {}) {
    const me = await services().api.get<Me>('/v1/me')
    if (options.carryOver && me.role !== 'admin')
      await carryOverLocalEntries(await openLocalDb(), me.id)
    user.value = { id: me.id, name: me.name, email: me.email, role: me.role }
    suggestions.value = me.suggestions
    profile.value = me.profile ?? { ...EMPTY_PROFILE }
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
    await loadProfile({ carryOver: true })
    return { ok: true }
  }

  async function signUp(input: SignUpInput): Promise<AuthOutcome> {
    // The agreement is only sent once the form's box was ticked (FR-072b).
    const result = await services().auth.signUp.email({ ...input, acceptTerms: true } as never)
    if (result.error) return { ok: false, message: friendly(result.error) }
    await loadProfile({ carryOver: true })
    return { ok: true }
  }

  async function signOut() {
    const owner = user.value?.id ?? null
    await services()
      .auth.signOut()
      .catch(() => undefined)
    await services().tokenStorage.clear()
    writeProfile(null)
    user.value = null
    // The next person sees only what was made while signed out (FR-076).
    if (owner) await purgeAccountData(await openLocalDb(), owner)
  }

  /** The account was deleted on the server, which also ended every session. Clear what is left here. */
  async function finishAccountDeletion() {
    const owner = user.value?.id ?? null
    await services().tokenStorage.clear()
    writeProfile(null)
    user.value = null
    suggestions.value = { pending: 0, limit: 5 }
    profile.value = { ...EMPTY_PROFILE }
    if (owner) await purgeAccountData(await openLocalDb(), owner)
  }

  /** Changes the name shown in the app, after the server accepted it. */
  function setName(name: string) {
    if (!user.value) return
    user.value = { ...user.value, name }
    writeProfile(user.value)
  }

  /** Takes the personal details the server answered with after a change (FR-074a). */
  function setProfile(next: Profile) {
    profile.value = next
  }

  return {
    user,
    suggestions,
    profile,
    setProfile,
    ready,
    isSignedIn,
    isAdmin,
    atSuggestionLimit,
    applyQuota,
    restore,
    signIn,
    signUp,
    signOut,
    finishAccountDeletion,
    setName,
    loadProfile,
  }
})
