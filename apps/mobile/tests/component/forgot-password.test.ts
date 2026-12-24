// Asking for a password reset link (US9 scenarios 15 to 17; FR-073).
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { createMemoryHistory } from 'vue-router'
import ForgotPasswordView from '../../src/features/auth/ForgotPasswordView.vue'
import { setServices } from '../../src/lib/services'
import { createMemoryTokenStorage } from '../../src/lib/token-storage'
import { createAppRouter } from '../../src/router'

type Reply = { data: unknown; error: { message?: string; status?: number; code?: string } | null }
let online = true
const mounted: ReturnType<typeof mount>[] = []

async function open(
  reply: Reply | (() => never) = { data: { status: true }, error: null },
  path = '/forgot-password',
) {
  const request = vi.fn(async () => {
    if (!online) throw new TypeError('Failed to fetch')
    if (typeof reply === 'function') return reply()
    return reply
  })
  setServices({
    tokenStorage: createMemoryTokenStorage(),
    auth: { requestPasswordReset: request },
    api: { get: vi.fn() },
  } as never)
  const router = createAppRouter(createMemoryHistory())
  router.push(path)
  await router.isReady()
  const wrapper = mount(ForgotPasswordView, {
    global: { plugins: [router] },
    attachTo: document.body,
  })
  mounted.push(wrapper)
  await flushPromises()
  return { wrapper, request, router }
}

const submit = async (wrapper: ReturnType<typeof mount>, email: string) => {
  await wrapper.get('input[name="email"]').setValue(email)
  await wrapper.get('form').trigger('submit')
  await flushPromises()
}
const status = (wrapper: ReturnType<typeof mount>) =>
  wrapper.find('[data-testid="reset-sent"]').exists()
    ? wrapper.get('[data-testid="reset-sent"]').text()
    : null

beforeEach(() => {
  online = true
  setActivePinia(createPinia())
  vi.spyOn(navigator, 'onLine', 'get').mockImplementation(() => online)
})
afterEach(() => {
  vi.restoreAllMocks()
  for (const wrapper of mounted.splice(0)) wrapper.unmount()
  document.body.innerHTML = ''
})

describe('asking for the link (scenario 15)', () => {
  test('has an email field and a button, and a way back to sign in', async () => {
    const { wrapper } = await open()
    expect(wrapper.find('input[name="email"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('Send reset link')
    expect(wrapper.find('a[href="/sign-in"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="reset-sent"]').exists()).toBe(false)
  })

  test('sends the address and where the emailed link should land', async () => {
    const { wrapper, request } = await open()
    await submit(wrapper, 'sam@poopal.test')
    expect(request).toHaveBeenCalledTimes(1)
    const [body] = request.mock.calls[0] as unknown as [{ email: string; redirectTo: string }]
    expect(body.email).toBe('sam@poopal.test')
    expect(body.redirectTo).toMatch(/\/reset-password$/)
  })

  test('says that if an account exists an email was sent', async () => {
    const { wrapper } = await open()
    await submit(wrapper, 'sam@poopal.test')
    expect(status(wrapper)).toMatch(/if an account exists/i)
    expect(status(wrapper)).toMatch(/reset link/i)
  })

  test('says exactly the same thing whether or not the server found an account', async () => {
    const known = await open({ data: { status: true }, error: null })
    await submit(known.wrapper, 'sam@poopal.test')
    const unknown = await open({
      data: null,
      error: { message: 'User not found', status: 404, code: 'USER_NOT_FOUND' },
    })
    await submit(unknown.wrapper, 'nobody@poopal.test')
    const failed = await open({ data: null, error: { message: 'Server error', status: 500 } })
    await submit(failed.wrapper, 'other@poopal.test')
    expect(status(unknown.wrapper)).not.toBeNull()
    expect(status(unknown.wrapper)).toBe(status(known.wrapper))
    expect(status(failed.wrapper)).toBe(status(known.wrapper))
  })

  test('the message never repeats the address back as proof it exists', async () => {
    const { wrapper } = await open()
    await submit(wrapper, 'sam@poopal.test')
    expect(wrapper.text()).not.toContain('sam@poopal.test')
  })

  test.each(['', 'not-an-email', 'a@b'])(
    'an address of %j is refused before anything is sent',
    async (value) => {
      const { wrapper, request } = await open()
      await submit(wrapper, value)
      expect(request).not.toHaveBeenCalled()
      expect(wrapper.find('[role="alert"]').exists()).toBe(true)
      expect(status(wrapper)).toBeNull()
    },
  )

  test('cannot be sent twice at once', async () => {
    const { wrapper, request } = await open()
    await wrapper.get('input[name="email"]').setValue('sam@poopal.test')
    void wrapper.get('form').trigger('submit')
    void wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(request).toHaveBeenCalledTimes(1)
  })
})

describe('with no network', () => {
  test('the request is not sent, and the user is told to try again with a connection', async () => {
    const { wrapper, request } = await open()
    online = false
    await submit(wrapper, 'sam@poopal.test')
    expect(request).not.toHaveBeenCalled()
    expect(wrapper.get('[role="alert"]').text()).toMatch(/connection/i)
    expect(status(wrapper)).toBeNull()
  })

  test('a request that fails on the way is the same, and the form stays for another try', async () => {
    const { wrapper } = await open(() => {
      throw new TypeError('Failed to fetch')
    })
    await submit(wrapper, 'sam@poopal.test')
    expect(wrapper.get('[role="alert"]').text()).toMatch(/connection/i)
    expect(status(wrapper)).toBeNull()
    expect(wrapper.find('input[name="email"]').exists()).toBe(true)
  })
})

describe('a link that no longer works (scenario 17)', () => {
  test('is explained, with the form right there to ask for a new one', async () => {
    const { wrapper } = await open(undefined, '/forgot-password?expired=1')
    expect(wrapper.get('[data-testid="reset-expired"]').text()).toMatch(/no longer valid/i)
    expect(wrapper.find('input[name="email"]').exists()).toBe(true)
  })

  test('is not shown on a normal visit', async () => {
    const { wrapper } = await open()
    expect(wrapper.find('[data-testid="reset-expired"]').exists()).toBe(false)
  })

  test('asking again after an expired link works the same', async () => {
    const { wrapper, request } = await open(undefined, '/forgot-password?expired=1')
    await submit(wrapper, 'sam@poopal.test')
    expect(request).toHaveBeenCalledTimes(1)
    expect(status(wrapper)).toMatch(/if an account exists/i)
  })
})
