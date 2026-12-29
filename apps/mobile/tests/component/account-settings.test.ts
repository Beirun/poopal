// Account Settings: its Profile and Security sections, and deleting the account (US9 scenarios 8, 11, 12, 13; FR-074, FR-075).
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { createMemoryHistory } from 'vue-router'
import AccountSettings from '../../src/features/settings/AccountSettings.vue'
import { useSessionStore } from '../../src/features/auth/session'
import { setLocalDb } from '../../src/lib/local-db'
import { insertEntry } from '../../src/lib/local-db/entry-repo'
import type { SqlExecutor } from '../../src/lib/local-db/executor'
import { migrate } from '../../src/lib/local-db/migrations'
import { createWasmExecutor } from '../../src/lib/local-db/wasm-executor'
import { setServices } from '../../src/lib/services'
import { createMemoryTokenStorage } from '../../src/lib/token-storage'
import { createAppRouter } from '../../src/router'

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock('vue-sonner', async (original) => ({
  ...(await original<typeof import('vue-sonner')>()),
  toast,
}))

type Reply = { data: unknown; error: { message?: string; status?: number; code?: string } | null }
const ok: Reply = { data: { status: true }, error: null }

let db: SqlExecutor
let online = true
const mounted: ReturnType<typeof mount>[] = []
const one = (selector: string) => document.body.querySelector<HTMLElement>(selector)
const button = (name: string) =>
  Array.from(document.body.querySelectorAll('button')).find(
    (b) => b.textContent?.trim() === name,
  ) as HTMLButtonElement | undefined

async function open(
  role: 'user' | 'admin' = 'user',
  replies: { update?: Reply; password?: Reply; remove?: Reply } = {},
) {
  const tokens = createMemoryTokenStorage()
  await tokens.set('t')
  const call = (reply: Reply | undefined) =>
    vi.fn(async () => {
      if (!online) throw new TypeError('Failed to fetch')
      return reply ?? ok
    })
  const auth = {
    updateUser: call(replies.update),
    changePassword: call(replies.password),
    deleteUser: call(replies.remove),
    signOut: vi.fn(async () => ok),
  }
  setServices({ tokenStorage: tokens, auth, api: { get: vi.fn(), post: vi.fn() } } as never)
  const session = useSessionStore()
  session.user = { id: 'user-1', name: 'Sam', email: 'sam@poopal.test', role }
  const router = createAppRouter(createMemoryHistory())
  router.push('/settings/account')
  await router.isReady()
  const wrapper = mount(AccountSettings, { global: { plugins: [router] }, attachTo: document.body })
  mounted.push(wrapper)
  await flushPromises()
  return { wrapper, auth, session, router, tokens }
}

const type = async (selector: string, value: string) => {
  const input = one(selector) as HTMLInputElement
  input.value = value
  input.dispatchEvent(new Event('input', { bubbles: true }))
  await flushPromises()
}
const alerts = () =>
  Array.from(document.body.querySelectorAll('[role="alert"]')).map((a) => a.textContent?.trim())

beforeEach(async () => {
  online = true
  toast.success.mockReset()
  toast.error.mockReset()
  db = await createWasmExecutor({ storage: 'memory' })
  await migrate(db)
  setLocalDb(db)
  setActivePinia(createPinia())
})
afterEach(() => {
  for (const wrapper of mounted.splice(0)) wrapper.unmount()
  document.body.innerHTML = ''
})

describe('the sections (scenario 8; FR-074)', () => {
  const section = (title: string) =>
    Array.from(document.body.querySelectorAll('[data-testid="settings-section"]')).find(
      (el) => el.querySelector('h2')?.textContent?.trim() === title,
    ) as HTMLElement | undefined

  test('has a Profile section and a Security section, each with a title and a description', async () => {
    await open()
    expect(one('h1')!.textContent?.trim()).toBe('Account Settings')
    const titles = Array.from(
      document.body.querySelectorAll('[data-testid="settings-section"] h2'),
    ).map((h) => h.textContent?.trim())
    expect(titles).toEqual(['Profile', 'Security'])
    for (const title of titles)
      expect(section(title!)!.querySelector('p')!.textContent!.length).toBeGreaterThan(10)
  })

  test('Profile has a Personal Info row that opens its own screen', async () => {
    await open()
    const row = section('Profile')!.querySelector<HTMLAnchorElement>('a')!
    expect(row.textContent).toContain('Personal Info')
    expect(row.getAttribute('href')).toBe('/settings/account/personal')
    expect(row.querySelector('svg')).not.toBeNull()
  })

  test('Security has Change Password, which opens its own screen, then Delete account', async () => {
    await open()
    const rows = Array.from(section('Security')!.querySelectorAll('a, button')).map((r) =>
      r.textContent?.trim(),
    )
    expect(rows).toEqual(['Change Password', 'Delete account'])
    expect(section('Security')!.querySelector('a')!.getAttribute('href')).toBe(
      '/settings/account/password',
    )
  })

  test('the rows sit in one rounded card, divided by lines', async () => {
    await open()
    const card = section('Security')!.querySelector('[data-testid="settings-card"]')!
    expect(card.className).toMatch(/rounded-/)
    expect(card.className).toMatch(/divide-y/)
  })
})

describe('deleting the account (scenarios 11 to 13)', () => {
  test('has a Delete account button, and tapping it explains before anything is removed', async () => {
    const { auth } = await open()
    button('Delete account')!.click()
    await flushPromises()
    const dialog = one('[role="alertdialog"]')!
    expect(dialog.textContent).toMatch(/entries and personal details/i)
    expect(dialog.textContent).toMatch(/permanently/i)
    expect(dialog.textContent).toMatch(/locations you suggested/i)
    expect(dialog.textContent).toMatch(/no name/i)
    expect(button('Cancel')).toBeTruthy()
    expect(auth.deleteUser).not.toHaveBeenCalled()
  })

  test('Cancel removes nothing and the user stays signed in (scenario 13)', async () => {
    const { auth, session } = await open()
    await insertEntry(db, { owner: 'user-1', loggedAt: new Date(), place: { kind: 'home' } })
    button('Delete account')!.click()
    await flushPromises()
    button('Cancel')!.click()
    await flushPromises()
    expect(one('[role="alertdialog"]')).toBeNull()
    expect(auth.deleteUser).not.toHaveBeenCalled()
    expect(session.user).not.toBeNull()
    expect(await db.select('select * from local_entry')).toHaveLength(1)
  })

  test('asks for the password, and does not send without it', async () => {
    const { auth } = await open()
    button('Delete account')!.click()
    await flushPromises()
    button('Delete my account')!.click()
    await flushPromises()
    expect(auth.deleteUser).not.toHaveBeenCalled()
    expect(alerts().join(' ')).toMatch(/enter your password/i)
  })

  test('confirming removes the account, signs out, clears the device, and goes to the Dashboard (scenario 12)', async () => {
    const { auth, session, router, tokens } = await open()
    await insertEntry(db, { owner: 'user-1', loggedAt: new Date(), place: { kind: 'home' } })
    await insertEntry(db, { owner: null, loggedAt: new Date(), place: { kind: 'unpinned' } })
    button('Delete account')!.click()
    await flushPromises()
    await type('#delete-password', 'my-password-1')
    button('Delete my account')!.click()
    await flushPromises()
    expect(auth.deleteUser).toHaveBeenCalledWith({ password: 'my-password-1' })
    expect(session.user).toBeNull()
    expect(await tokens.get()).toBeNull()
    expect(await db.select('select owner_id from local_entry')).toEqual([{ owner_id: null }])
    // The first visit loads the whole Dashboard screen, which takes longer than the default second on a slow runner.
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/dashboard'), {
      timeout: 10_000,
    })
  })

  test('a wrong password keeps the account and says so', async () => {
    const { session } = await open('user', {
      remove: {
        data: null,
        error: { message: 'Invalid password', status: 400, code: 'INVALID_PASSWORD' },
      },
    })
    button('Delete account')!.click()
    await flushPromises()
    await type('#delete-password', 'wrong-password-1')
    button('Delete my account')!.click()
    await flushPromises()
    expect(alerts().join(' ')).toMatch(/password is wrong/i)
    expect(session.user).not.toBeNull()
  })

  test('with no connection nothing is removed and the user is told', async () => {
    const { session } = await open()
    await insertEntry(db, { owner: 'user-1', loggedAt: new Date(), place: { kind: 'home' } })
    online = false
    button('Delete account')!.click()
    await flushPromises()
    await type('#delete-password', 'my-password-1')
    button('Delete my account')!.click()
    await flushPromises()
    expect(alerts().join(' ')).toMatch(/could not|connection/i)
    expect(session.user).not.toBeNull()
    expect(await db.select('select * from local_entry')).toHaveLength(1)
  })

  test('the password typed in the dialog is forgotten when it is closed', async () => {
    await open()
    button('Delete account')!.click()
    await flushPromises()
    await type('#delete-password', 'my-password-1')
    button('Cancel')!.click()
    await flushPromises()
    button('Delete account')!.click()
    await flushPromises()
    expect((one('#delete-password') as HTMLInputElement).value).toBe('')
  })
})

describe('an admin', () => {
  test('gets Personal Info and Change Password, but is not offered Delete account', async () => {
    await open('admin')
    expect(document.body.textContent).toContain('Personal Info')
    expect(document.body.textContent).toContain('Change Password')
    expect(button('Delete account')).toBeUndefined()
    expect(document.body.textContent).not.toMatch(/delete account/i)
  })
})
