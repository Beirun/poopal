// Account settings: name, password, and deleting the account (US9 scenarios 8, 11, 12, 13; FR-074, FR-075).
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

describe('the display name (scenario 8)', () => {
  test('shows the current name and the email, which cannot be edited here', async () => {
    await open()
    expect((one('#display-name') as HTMLInputElement).value).toBe('Sam')
    expect(document.body.textContent).toContain('sam@poopal.test')
    expect(one('#display-name')!.tagName).toBe('INPUT')
    expect(
      document.body.querySelector('input[type="email"]:not([readonly]):not([disabled])'),
    ).toBeNull()
  })

  test('saving sends the new name and shows it everywhere', async () => {
    const { auth, session } = await open()
    await type('#display-name', '  Sam Reyes  ')
    button('Save name')!.click()
    await flushPromises()
    expect(auth.updateUser).toHaveBeenCalledWith({ name: 'Sam Reyes' })
    expect(session.user?.name).toBe('Sam Reyes')
    expect(toast.success).toHaveBeenCalled()
  })

  test.each([
    ['', /enter your name/i],
    ['x'.repeat(61), /60/],
  ])('a name of %j is refused before anything is sent', async (value, message) => {
    const { auth, session } = await open()
    await type('#display-name', value)
    button('Save name')!.click()
    await flushPromises()
    expect(auth.updateUser).not.toHaveBeenCalled()
    expect(alerts().join(' ')).toMatch(message)
    expect(session.user?.name).toBe('Sam')
  })

  test('does nothing when the name did not change', async () => {
    const { auth } = await open()
    button('Save name')!.click()
    await flushPromises()
    expect(auth.updateUser).not.toHaveBeenCalled()
  })

  test('a failure is explained and the old name stays', async () => {
    const { session } = await open('user', {
      update: { data: null, error: { message: 'Nope', status: 500 } },
    })
    await type('#display-name', 'Someone else')
    button('Save name')!.click()
    await flushPromises()
    expect(alerts().join(' ')).toMatch(/could not save|try again/i)
    expect(session.user?.name).toBe('Sam')
  })

  test('with no connection it says so', async () => {
    const { session } = await open()
    online = false
    await type('#display-name', 'Someone else')
    button('Save name')!.click()
    await flushPromises()
    expect(alerts().join(' ')).toMatch(/connection|offline/i)
    expect(session.user?.name).toBe('Sam')
  })
})

describe('the password (scenario 8)', () => {
  const fill = async (current: string, next: string, again = next) => {
    await type('#current-password', current)
    await type('#new-password', next)
    await type('#confirm-password', again)
  }

  test('changing it sends the old and the new one, and clears the form', async () => {
    const { auth } = await open()
    await fill('old-password-1', 'new-password-1')
    button('Change password')!.click()
    await flushPromises()
    expect(auth.changePassword).toHaveBeenCalledWith({
      currentPassword: 'old-password-1',
      newPassword: 'new-password-1',
      revokeOtherSessions: false,
    })
    expect(toast.success).toHaveBeenCalled()
    expect((one('#current-password') as HTMLInputElement).value).toBe('')
    expect((one('#new-password') as HTMLInputElement).value).toBe('')
  })

  test.each([
    ['', 'new-password-1', 'new-password-1', /current password/i],
    ['old-password-1', 'short', 'short', /at least 8/i],
    ['old-password-1', 'new-password-1', 'something-else-1', /do not match/i],
  ])('is refused before sending: %j %j %j', async (current, next, again, message) => {
    const { auth } = await open()
    await fill(current, next, again)
    button('Change password')!.click()
    await flushPromises()
    expect(auth.changePassword).not.toHaveBeenCalled()
    expect(alerts().join(' ')).toMatch(message)
  })

  test('a wrong current password is said plainly', async () => {
    await open('user', {
      password: {
        data: null,
        error: { message: 'Invalid password', status: 400, code: 'INVALID_PASSWORD' },
      },
    })
    await fill('wrong-password-1', 'new-password-1')
    button('Change password')!.click()
    await flushPromises()
    expect(alerts().join(' ')).toMatch(/current password is wrong/i)
    expect(toast.success).not.toHaveBeenCalled()
  })

  test('with no connection it says so and keeps what was typed', async () => {
    await open()
    online = false
    await fill('old-password-1', 'new-password-1')
    button('Change password')!.click()
    await flushPromises()
    expect(alerts().join(' ')).toMatch(/connection|offline/i)
    expect((one('#new-password') as HTMLInputElement).value).toBe('new-password-1')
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
  test('can change the name and the password, but is not offered Delete account', async () => {
    await open('admin')
    expect(button('Save name')).toBeTruthy()
    expect(button('Change password')).toBeTruthy()
    expect(button('Delete account')).toBeUndefined()
    expect(document.body.textContent).not.toMatch(/delete account/i)
  })
})
