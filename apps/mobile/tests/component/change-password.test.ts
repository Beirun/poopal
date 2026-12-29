// Change Password, a screen of its own in Account Settings (US9 scenario 23; FR-074d).
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { createMemoryHistory } from 'vue-router'
import ChangePasswordView from '../../src/features/settings/ChangePasswordView.vue'
import { useSessionStore } from '../../src/features/auth/session'
import { setLocalDb } from '../../src/lib/local-db'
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
  router.push('/settings/account/password')
  await router.isReady()
  const wrapper = mount(ChangePasswordView, {
    global: { plugins: [router] },
    attachTo: document.body,
  })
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

describe('the screen (scenario 18)', () => {
  test('has a title and a back button to Account Settings', async () => {
    await open()
    expect(one('h1')!.textContent?.trim()).toBe('Change Password')
    expect(one('a[aria-label="Back to Account Settings"]')!.getAttribute('href')).toBe(
      '/settings/account',
    )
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
