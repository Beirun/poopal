// Sign-in and sign-up forms and the session they create (US9 scenarios 9 and 10 at the UI level, FR-072).
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { createMemoryHistory } from 'vue-router'
import SignInView from '../../src/features/auth/SignInView.vue'
import SignUpView from '../../src/features/auth/SignUpView.vue'
import { useSessionStore } from '../../src/features/auth/session'
import { installGuards } from '../../src/features/auth/guards'
import { setLocalDb } from '../../src/lib/local-db'
import { migrate } from '../../src/lib/local-db/migrations'
import { createWasmExecutor } from '../../src/lib/local-db/wasm-executor'
import { setServices } from '../../src/lib/services'
import { createMemoryTokenStorage } from '../../src/lib/token-storage'
import { createAppRouter } from '../../src/router'

type AuthResult = {
  data: unknown
  error: { message: string; status: number; code?: string } | null
}

function fakeServices(options: { signIn?: AuthResult; signUp?: AuthResult; me?: unknown } = {}) {
  const tokens = createMemoryTokenStorage()
  const ok: AuthResult = { data: { user: {} }, error: null }
  const auth = {
    signIn: {
      email: vi.fn(async () => {
        await tokens.set('t')
        return options.signIn ?? ok
      }),
    },
    signUp: {
      email: vi.fn(async () => {
        await tokens.set('t')
        return options.signUp ?? ok
      }),
    },
    signOut: vi.fn(async () => ({ data: { success: true }, error: null })),
  }
  const me = options.me ?? {
    id: 'u1',
    name: 'Sam',
    email: 'sam@poopal.test',
    role: 'user',
    suggestions: { pending: 0, limit: 5 },
    profile: {
      firstName: 'Sam',
      lastName: 'Cruz',
      gender: 'female',
      birthdate: '1995-05-17',
      genderLockedUntil: null,
      birthdateLockedUntil: null,
    },
  }
  const api = { get: vi.fn(async () => me), post: vi.fn(), put: vi.fn(), delete: vi.fn() }
  setServices({ tokenStorage: tokens, auth, api } as never)
  return { auth, api, tokens }
}

async function mountView(view: typeof SignInView, path: string) {
  const router = createAppRouter(createMemoryHistory())
  router.push(path)
  await router.isReady()
  const wrapper = mount(view, { global: { plugins: [router] } })
  return { wrapper, router }
}

const fill = async (wrapper: ReturnType<typeof mount>, values: Record<string, string>) => {
  for (const [name, value] of Object.entries(values))
    await wrapper.get(`input[name="${name}"]`).setValue(value)
}

beforeEach(async () => {
  setActivePinia(createPinia())
  // Signing in hands over entries made while signed out, so the device database has to exist.
  const db = await createWasmExecutor({ storage: 'memory' })
  await migrate(db)
  setLocalDb(db)
})

describe('SignInView', () => {
  test('has email and password fields and a Sign in button', async () => {
    fakeServices()
    const { wrapper } = await mountView(SignInView, '/sign-in')
    expect(wrapper.find('input[name="email"]').exists()).toBe(true)
    expect(wrapper.find('input[name="password"][type="password"]').exists()).toBe(true)
    expect(wrapper.get('button[type="submit"]').text()).toBe('Sign in')
    expect(wrapper.text()).toContain('Forgot password')
  })

  test('checks the form before calling the server', async () => {
    const { auth } = fakeServices()
    const { wrapper } = await mountView(SignInView, '/sign-in')
    await fill(wrapper, { email: 'not-an-email', password: '' })
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(wrapper.findAll('[role="alert"]').length).toBeGreaterThan(0)
    expect(auth.signIn.email).not.toHaveBeenCalled()
  })

  test('signs in, loads the role, and opens the Dashboard', async () => {
    const { auth } = fakeServices({
      me: {
        id: 'a1',
        name: 'Admin',
        email: 'admin@poopal.test',
        role: 'admin',
        suggestions: { pending: 0, limit: null },
      },
    })
    const { wrapper, router } = await mountView(SignInView, '/sign-in')
    await fill(wrapper, { email: 'admin@poopal.test', password: 'poopal-dev-1234' })
    await wrapper.get('form').trigger('submit')
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/dashboard'), {
      timeout: 5000,
    })
    expect(auth.signIn.email).toHaveBeenCalledWith({
      email: 'admin@poopal.test',
      password: 'poopal-dev-1234',
    })
    const session = useSessionStore()
    expect(session.isSignedIn).toBe(true)
    expect(session.isAdmin).toBe(true)
  })

  test('shows a clear message when the credentials are wrong, and stays signed out', async () => {
    fakeServices({
      signIn: { data: null, error: { message: 'Invalid email or password', status: 401 } },
    })
    const { wrapper, router } = await mountView(SignInView, '/sign-in')
    await fill(wrapper, { email: 'a@b.test', password: 'wrong-password' })
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(wrapper.text()).toMatch(/wrong email or password/i)
    expect(router.currentRoute.value.path).toBe('/sign-in')
    expect(useSessionStore().isSignedIn).toBe(false)
  })
})

describe('SignUpView (US9 scenarios 24 and 25; FR-072a, FR-072b)', () => {
  const details = {
    firstName: 'Sam',
    lastName: 'Cruz',
    name: 'Sammy',
    email: 'sam@poopal.test',
    password: 'password-123',
    birthdate: '1995-05-17',
  }
  const pick = async (wrapper: ReturnType<typeof mount>, gender: string) =>
    wrapper.get(`[role="radio"][data-gender="${gender}"]`).trigger('click')
  const agree = async (wrapper: ReturnType<typeof mount>) =>
    wrapper.get('[role="checkbox"]#accept-terms').trigger('click')
  const submit = (wrapper: ReturnType<typeof mount>) => wrapper.get('button[type="submit"]')

  test('asks for every detail, with no way to choose a role', async () => {
    fakeServices()
    const { wrapper } = await mountView(SignUpView, '/sign-up')
    for (const name of ['firstName', 'lastName', 'name', 'birthdate', 'email', 'password'])
      expect(wrapper.find(`input[name="${name}"]`).exists(), name).toBe(true)
    expect(wrapper.get('input[name="birthdate"]').attributes('type')).toBe('date')
    expect(wrapper.find('select[name="role"], input[name="role"]').exists()).toBe(false)
  })

  test('offers Male, Female, and Prefer not to say, each with its icon', async () => {
    fakeServices()
    const { wrapper } = await mountView(SignUpView, '/sign-up')
    const options = wrapper.findAll('[role="radio"]')
    expect(options.map((o) => o.text())).toEqual(['Male', 'Female', 'Prefer not to say'])
    for (const gender of ['male', 'female', 'unspecified'])
      expect(wrapper.find(`[data-testid="gender-icon-${gender}"]`).exists(), gender).toBe(true)
    await pick(wrapper, 'female')
    expect(wrapper.get('[data-gender="female"]').attributes('aria-checked')).toBe('true')
    expect(wrapper.get('[data-gender="male"]').attributes('aria-checked')).toBe('false')
  })

  test('the agreement links open both policies', async () => {
    fakeServices()
    const { wrapper } = await mountView(SignUpView, '/sign-up')
    const label = wrapper.get('[data-testid="accept-terms-row"]')
    expect(label.text()).toMatch(/I agree to the Terms and Conditions and the Privacy Policy/)
    const links = label.findAll('a').map((a) => a.attributes('href'))
    expect(links).toEqual(['/settings/terms', '/settings/privacy'])
  })

  test('Sign up stays off until the agreement is ticked', async () => {
    fakeServices()
    const { wrapper } = await mountView(SignUpView, '/sign-up')
    await fill(wrapper, details)
    await pick(wrapper, 'female')
    expect(submit(wrapper).attributes('disabled')).toBeDefined()
    await agree(wrapper)
    expect(submit(wrapper).attributes('disabled')).toBeUndefined()
  })

  test('creates a regular user with every detail and opens the Dashboard', async () => {
    const { auth } = fakeServices()
    const { wrapper, router } = await mountView(SignUpView, '/sign-up')
    await fill(wrapper, details)
    await pick(wrapper, 'female')
    await agree(wrapper)
    await wrapper.get('form').trigger('submit')
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/dashboard'), {
      timeout: 5000,
    })
    expect(auth.signUp.email).toHaveBeenCalledWith({
      name: 'Sammy',
      email: 'sam@poopal.test',
      password: 'password-123',
      firstName: 'Sam',
      lastName: 'Cruz',
      gender: 'female',
      birthdate: '1995-05-17',
      acceptTerms: true,
    })
    expect(useSessionStore().isAdmin).toBe(false)
  })

  test('an empty display name becomes the first and last name together', async () => {
    const { auth } = fakeServices()
    const { wrapper } = await mountView(SignUpView, '/sign-up')
    await fill(wrapper, { ...details, name: '' })
    await pick(wrapper, 'male')
    await agree(wrapper)
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(auth.signUp.email).toHaveBeenCalledWith(expect.objectContaining({ name: 'Sam Cruz' }))
  })

  test.each([
    ['a missing first name', { firstName: '' }, true],
    ['a short password', { password: 'short' }, true],
    ['a birthdate that makes the user younger than 13', { birthdate: '2020-01-01' }, true],
    ['no gender', {}, false],
  ])('explains %s next to its field, and sends nothing', async (_label, over, withGender) => {
    const { auth } = fakeServices()
    const { wrapper } = await mountView(SignUpView, '/sign-up')
    await fill(wrapper, { ...details, ...over })
    if (withGender) await pick(wrapper, 'female')
    await agree(wrapper)
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(wrapper.findAll('[role="alert"]').length).toBeGreaterThanOrEqual(1)
    expect(auth.signUp.email).not.toHaveBeenCalled()
  })

  test('says so when the email is already used', async () => {
    fakeServices({
      signUp: {
        data: null,
        error: { message: 'User already exists', status: 422, code: 'USER_ALREADY_EXISTS' },
      },
    })
    const { wrapper } = await mountView(SignUpView, '/sign-up')
    await fill(wrapper, details)
    await pick(wrapper, 'female')
    await agree(wrapper)
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(wrapper.text()).toMatch(/already exists/i)
  })
})

describe('the session store', () => {
  test('signing out clears the token and the user', async () => {
    const { tokens, auth } = fakeServices()
    const session = useSessionStore()
    await session.signIn('sam@poopal.test', 'password-123')
    expect(session.isSignedIn).toBe(true)
    await session.signOut()
    expect(auth.signOut).toHaveBeenCalled()
    expect(await tokens.get()).toBeNull()
    expect(session.isSignedIn).toBe(false)
  })

  test('restores the user from a saved token when the app starts', async () => {
    const { tokens } = fakeServices()
    await tokens.set('saved')
    const session = useSessionStore()
    await session.restore()
    expect(session.isSignedIn).toBe(true)
    expect(session.ready).toBe(true)
  })

  test('stays signed in from the saved profile when the server cannot be reached', async () => {
    const { tokens, api } = fakeServices()
    await tokens.set('saved')
    const first = useSessionStore()
    await first.restore()
    expect(first.isSignedIn).toBe(true)

    setActivePinia(createPinia())
    api.get.mockRejectedValueOnce(Object.assign(new Error('offline'), { name: 'NetworkError' }))
    const second = useSessionStore()
    await second.restore()
    expect(second.isSignedIn).toBe(true)
    expect(second.user?.email).toBe('sam@poopal.test')
  })

  test('starts signed out when there is no saved token', async () => {
    fakeServices()
    const session = useSessionStore()
    await session.restore()
    expect(session.isSignedIn).toBe(false)
    expect(session.ready).toBe(true)
  })
})

describe('route guards (they only hide screens, the server decides)', () => {
  const guarded = (role: 'user' | 'admin' | null) => {
    fakeServices()
    const router = createAppRouter(createMemoryHistory())
    router.addRoute({
      path: '/private',
      component: { template: '<p>private</p>' },
      meta: { requiresAuth: true },
    })
    router.addRoute({
      path: '/admin-only',
      component: { template: '<p>admin</p>' },
      meta: { requiresAdmin: true },
    })
    const session = useSessionStore()
    if (role) session.user = { id: 'x', name: 'X', email: 'x@y.test', role }
    session.ready = true
    installGuards(router, session)
    return router
  }

  test('a signed-out visitor is sent to sign in and brought back afterwards', async () => {
    const router = guarded(null)
    await router.push('/private')
    expect(router.currentRoute.value.path).toBe('/sign-in')
    expect(router.currentRoute.value.query.redirect).toBe('/private')
  })

  test('a regular user cannot open an admin screen', async () => {
    const router = guarded('user')
    await router.push('/admin-only')
    expect(router.currentRoute.value.path).toBe('/dashboard')
  })

  test('an admin can', async () => {
    const router = guarded('admin')
    await router.push('/admin-only')
    expect(router.currentRoute.value.path).toBe('/admin-only')
  })
})
