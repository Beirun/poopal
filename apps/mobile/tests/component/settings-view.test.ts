// The Settings tab: the list, dark mode, and signing out (US9 scenarios 3, 4, 5, 7; FR-069 to FR-071, FR-076).
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { createMemoryHistory } from 'vue-router'
import { useSessionStore } from '../../src/features/auth/session'
import SettingsView from '../../src/features/settings/SettingsView.vue'
import { setLocalDb } from '../../src/lib/local-db'
import { insertEntry, listEntries } from '../../src/lib/local-db/entry-repo'
import { migrate } from '../../src/lib/local-db/migrations'
import type { SqlExecutor } from '../../src/lib/local-db/executor'
import { createWasmExecutor } from '../../src/lib/local-db/wasm-executor'
import { setServices } from '../../src/lib/services'
import { useThemeStore } from '../../src/lib/theme'
import { createMemoryTokenStorage } from '../../src/lib/token-storage'
import { createAppRouter } from '../../src/router'

let db: SqlExecutor
const mounted: ReturnType<typeof mount>[] = []
const one = (selector: string) => document.body.querySelector<HTMLElement>(selector)

async function open(who: 'user' | 'admin' | null) {
  const auth = { signOut: vi.fn(async () => ({ data: {}, error: null })) }
  setServices({
    tokenStorage: createMemoryTokenStorage(),
    auth,
    api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
  } as never)
  const session = useSessionStore()
  session.user = who ? { id: 'user-1', name: 'Sam', email: 'sam@poopal.test', role: who } : null
  const router = createAppRouter(createMemoryHistory())
  router.push('/settings')
  await router.isReady()
  const wrapper = mount(SettingsView, { global: { plugins: [router] }, attachTo: document.body })
  mounted.push(wrapper)
  await flushPromises()
  return { wrapper, session, auth, router }
}

const setting = async (key: string) =>
  (await db.select<{ value: string }>('select value from app_setting where key = ?', [key]))[0]
    ?.value ?? null
const button = (name: string) =>
  Array.from(document.body.querySelectorAll('button, a')).find(
    (b) => b.textContent?.trim() === name,
  ) as HTMLElement | undefined

beforeEach(async () => {
  db = await createWasmExecutor({ storage: 'memory' })
  await migrate(db)
  setLocalDb(db)
  setActivePinia(createPinia())
  document.documentElement.classList.remove('dark')
  try {
    localStorage.clear()
  } catch {
    // Not needed when storage is unavailable.
  }
})
afterEach(() => {
  for (const wrapper of mounted.splice(0)) wrapper.unmount()
  document.body.innerHTML = ''
  document.documentElement.classList.remove('dark')
})

describe('a signed-in user (scenario 3)', () => {
  test('sees Account Settings, a dark mode switch, and a full-width Logout', async () => {
    await open('user')
    expect(button('Account Settings')).toBeTruthy()
    expect(button('Account Settings')!.getAttribute('href')).toBe('/settings/account')
    expect(one('[data-testid="dark-mode-switch"]')).not.toBeNull()
    const logout = button('Logout')!
    expect(logout.className).toContain('w-full')
    expect(one('[data-testid="auth-row"]')).toBeNull()
  })

  test('the list reads Account Settings, then Suggestion History, then dark mode (FR-069)', async () => {
    await open('user')
    const order = Array.from(
      document.body.querySelectorAll('[data-testid="settings-list"] > *'),
    ).map((el) => el.getAttribute('data-testid'))
    expect(order).toEqual([
      'account-row',
      'suggestions-row',
      'dark-row',
      'privacy-row',
      'terms-row',
      'logout-row',
    ])
  })

  test('Suggestion History opens its own screen (US10 scenario 1)', async () => {
    await open('user')
    expect(button('Suggestion History')!.getAttribute('href')).toBe('/settings/suggestions')
  })

  test('an admin gets the same list without Suggestion History', async () => {
    await open('admin')
    expect(button('Account Settings')).toBeTruthy()
    expect(button('Logout')).toBeTruthy()
    expect(button('Suggestion History')).toBeUndefined()
  })

  test('still shows the About section with the map credit', async () => {
    await open('user')
    expect(document.body.textContent).toContain('OpenStreetMap')
  })
})

describe('someone who is not signed in (scenario 4)', () => {
  test('has Sign in and Sign up side by side where Logout would be', async () => {
    await open(null)
    expect(button('Logout')).toBeUndefined()
    const row = one('[data-testid="auth-row"]')!
    const labels = Array.from(row.querySelectorAll('a, button')).map((b) => b.textContent?.trim())
    expect(labels).toEqual(['Sign in', 'Sign up'])
    expect(row.className).toMatch(/flex|grid/)
    expect(button('Sign in')!.getAttribute('href')).toBe('/sign-in')
    expect(button('Sign up')!.getAttribute('href')).toBe('/sign-up')
  })

  test('has no Account Settings or Suggestion History, since there is no account', async () => {
    await open(null)
    expect(button('Account Settings')).toBeUndefined()
    expect(button('Suggestion History')).toBeUndefined()
  })

  test('can still use dark mode', async () => {
    await open(null)
    expect(one('[data-testid="dark-mode-switch"]')).not.toBeNull()
  })

  test('still reads the Privacy Policy and the Terms and Conditions, below dark mode (FR-069)', async () => {
    await open(null)
    const order = Array.from(
      document.body.querySelectorAll('[data-testid="settings-list"] > *'),
    ).map((el) => el.getAttribute('data-testid'))
    expect(order).toEqual(['dark-row', 'privacy-row', 'terms-row', 'auth-row'])
    expect(button('Privacy Policy')!.getAttribute('href')).toBe('/settings/privacy')
    expect(button('Terms and Conditions')!.getAttribute('href')).toBe('/settings/terms')
  })
})

describe('dark mode (scenario 5; FR-071)', () => {
  test('starts off, with the switch off', async () => {
    await open('user')
    expect(document.documentElement.classList.contains('dark')).toBe(false)
    expect(one('[data-testid="dark-mode-switch"]')!.getAttribute('aria-checked')).toBe('false')
  })

  test('turning it on changes the whole app at once and keeps the choice', async () => {
    await open('user')
    one('[data-testid="dark-mode-switch"]')!.click()
    await flushPromises()
    expect(document.documentElement.classList.contains('dark')).toBe(true)
    expect(one('[data-testid="dark-mode-switch"]')!.getAttribute('aria-checked')).toBe('true')
    expect(await setting('dark_mode')).toBe('1')
  })

  test('turning it off again undoes both', async () => {
    await open('user')
    const toggle = () => one('[data-testid="dark-mode-switch"]')!.click()
    toggle()
    await flushPromises()
    toggle()
    await flushPromises()
    expect(document.documentElement.classList.contains('dark')).toBe(false)
    expect(await setting('dark_mode')).toBe('0')
  })

  test('is remembered on the next launch, before anyone opens Settings', async () => {
    await open('user')
    one('[data-testid="dark-mode-switch"]')!.click()
    await flushPromises()
    // A new launch: a fresh app state, the same device database.
    document.documentElement.classList.remove('dark')
    setActivePinia(createPinia())
    await useThemeStore().init()
    expect(document.documentElement.classList.contains('dark')).toBe(true)
  })

  test('the Settings screen shows the saved choice when it opens', async () => {
    await db.execute("insert into app_setting (key, value) values ('dark_mode', '1')")
    await useThemeStore().init()
    await open('user')
    expect(one('[data-testid="dark-mode-switch"]')!.getAttribute('aria-checked')).toBe('true')
  })

  test('works the same for someone signed out', async () => {
    await open(null)
    one('[data-testid="dark-mode-switch"]')!.click()
    await flushPromises()
    expect(document.documentElement.classList.contains('dark')).toBe(true)
  })

  test('the first launch ignores a setting value it does not understand', async () => {
    await db.execute("insert into app_setting (key, value) values ('dark_mode', 'banana')")
    await useThemeStore().init()
    expect(document.documentElement.classList.contains('dark')).toBe(false)
  })
})

describe('logging out (scenario 7)', () => {
  test('signs out at once when nothing is waiting to be sent', async () => {
    const { session, auth } = await open('user')
    button('Logout')!.click()
    await flushPromises()
    expect(auth.signOut).toHaveBeenCalled()
    expect(session.user).toBeNull()
    expect(one('[role="alertdialog"]')).toBeNull()
    expect(button('Sign in')).toBeTruthy()
  })

  test('warns how many entries are still waiting, and lets the user cancel', async () => {
    const { session, auth } = await open('user')
    for (let n = 0; n < 3; n += 1)
      await db.execute(
        "insert into local_entry (id, owner_id, logged_at, place_kind, location_id, location_label, sync_state, deleted_at, server_seq, created_at) values (?, 'user-1', '2026-12-20T00:00:00.000Z', 'home', null, null, 'pending', null, null, '2026-12-20T00:00:00.000Z')",
        [`e${n}`],
      )
    button('Logout')!.click()
    await flushPromises()
    const dialog = one('[role="alertdialog"]')!
    expect(dialog.textContent).toMatch(/3 entries/)
    expect(dialog.textContent).toMatch(/not been sent|haven't been sent|waiting/i)
    ;(button('Cancel') as HTMLElement).click()
    await flushPromises()
    expect(one('[role="alertdialog"]')).toBeNull()
    expect(auth.signOut).not.toHaveBeenCalled()
    expect(session.user).not.toBeNull()
    expect((await listEntries(db, { owner: 'user-1' })).length).toBe(3)
  })

  test('says "1 entry" for one', async () => {
    await open('user')
    await db.execute(
      "insert into local_entry (id, owner_id, logged_at, place_kind, location_id, location_label, sync_state, deleted_at, server_seq, created_at) values ('e1', 'user-1', '2026-12-20T00:00:00.000Z', 'home', null, null, 'pending', null, null, '2026-12-20T00:00:00.000Z')",
    )
    button('Logout')!.click()
    await flushPromises()
    expect(one('[role="alertdialog"]')!.textContent).toMatch(/1 entry/)
  })

  test('signing out anyway removes the account’s entries from the device and keeps the signed-out ones', async () => {
    const { session, auth } = await open('user')
    await insertEntry(db, { owner: 'user-1', loggedAt: new Date(), place: { kind: 'home' } })
    await db.execute(
      "update local_entry set sync_state = 'pending', server_seq = null where owner_id = 'user-1'",
    )
    await insertEntry(db, { owner: null, loggedAt: new Date(), place: { kind: 'unpinned' } })
    button('Logout')!.click()
    await flushPromises()
    ;(button('Sign out anyway') as HTMLElement).click()
    await flushPromises()
    expect(auth.signOut).toHaveBeenCalled()
    expect(session.user).toBeNull()
    expect(await db.select('select owner_id from local_entry')).toEqual([{ owner_id: null }])
  })

  test('with nothing waiting, an entry already sent is simply removed from the device', async () => {
    await open('user')
    await insertEntry(db, { owner: 'user-1', loggedAt: new Date(), place: { kind: 'home' } })
    await db.execute("update local_entry set sync_state = 'synced', server_seq = 1")
    button('Logout')!.click()
    await flushPromises()
    expect(one('[role="alertdialog"]')).toBeNull()
    expect(await db.select('select * from local_entry')).toEqual([])
  })
})
