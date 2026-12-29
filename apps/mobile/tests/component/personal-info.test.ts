// Personal Info: names, display name, gender, and birthdate, with the 60-day lock (US9 scenarios 18 to 22;
// FR-074a to FR-074c).
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { createMemoryHistory } from 'vue-router'
import { useSessionStore } from '../../src/features/auth/session'
import PersonalInfoView from '../../src/features/settings/PersonalInfoView.vue'
import { ApiError, NetworkError } from '../../src/lib/api-client'
import { setServices } from '../../src/lib/services'
import { createMemoryTokenStorage } from '../../src/lib/token-storage'
import { createAppRouter } from '../../src/router'

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock('vue-sonner', async (original) => ({
  ...(await original<typeof import('vue-sonner')>()),
  toast,
}))

type Profile = {
  firstName: string | null
  lastName: string | null
  gender: 'male' | 'female' | 'unspecified' | null
  birthdate: string | null
  genderLockedUntil: string | null
  birthdateLockedUntil: string | null
}
const PROFILE: Profile = {
  firstName: 'Sam',
  lastName: 'Cruz',
  gender: 'female',
  birthdate: '1995-05-17',
  genderLockedUntil: null,
  birthdateLockedUntil: null,
}

const mounted: ReturnType<typeof mount>[] = []
const one = (selector: string) => document.body.querySelector<HTMLElement>(selector)
const input = (name: string) => one(`input[name="${name}"]`) as HTMLInputElement
const alerts = () =>
  Array.from(document.body.querySelectorAll('[role="alert"]')).map((a) => a.textContent?.trim())

async function open(profile: Partial<Profile> = {}, patch?: (body: unknown) => Promise<unknown>) {
  const sent: unknown[] = []
  const api = {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
    patch: vi.fn(async (_path: string, body: unknown) => {
      sent.push(body)
      if (patch) return patch(body)
      return { ...PROFILE, ...profile, name: 'Sammy', ...(body as object) }
    }),
  }
  setServices({ tokenStorage: createMemoryTokenStorage(), api, auth: {} } as never)
  const session = useSessionStore()
  session.user = { id: 'u1', name: 'Sammy', email: 'sam@poopal.test', role: 'user' }
  session.profile = { ...PROFILE, ...profile }
  const router = createAppRouter(createMemoryHistory())
  await router.push('/settings/account')
  await router.push('/settings/account/personal')
  const wrapper = mount(PersonalInfoView, {
    global: { plugins: [router] },
    attachTo: document.body,
  })
  mounted.push(wrapper)
  await flushPromises()
  return { wrapper, api, sent, session }
}

const type = async (name: string, value: string) => {
  input(name).value = value
  input(name).dispatchEvent(new Event('input', { bubbles: true }))
  await flushPromises()
}
const save = async () => {
  ;(one('button[type="submit"]') as HTMLButtonElement).click()
  await flushPromises()
}

beforeEach(() => {
  setActivePinia(createPinia())
  toast.success.mockReset()
  toast.error.mockReset()
})
afterEach(() => {
  for (const wrapper of mounted.splice(0)) wrapper.unmount()
  document.body.innerHTML = ''
})

describe('the screen (scenarios 18 and 19)', () => {
  test('has a title and a back button to Account Settings', async () => {
    await open()
    expect(one('h1')!.textContent?.trim()).toBe('Personal Info')
    expect(one('a[aria-label="Back to Account Settings"]')!.getAttribute('href')).toBe(
      '/settings/account',
    )
  })

  test('shows every detail the account holds', async () => {
    await open()
    expect(input('firstName').value).toBe('Sam')
    expect(input('lastName').value).toBe('Cruz')
    expect(input('name').value).toBe('Sammy')
    expect(input('birthdate').value).toBe('1995-05-17')
    expect(input('birthdate').type).toBe('date')
    expect(one('[data-gender="female"]')!.getAttribute('aria-checked')).toBe('true')
  })

  test('the gender choices are Male, Female, and Prefer not to say, with icons (scenario 20)', async () => {
    await open()
    const options = Array.from(document.body.querySelectorAll('[role="radio"]'))
    expect(options.map((o) => o.textContent?.trim())).toEqual([
      'Male',
      'Female',
      'Prefer not to say',
    ])
    for (const gender of ['male', 'female', 'unspecified'])
      expect(one(`[data-testid="gender-icon-${gender}"]`), gender).not.toBeNull()
  })
})

describe('saving (scenario 19)', () => {
  test('sends only what changed, and updates the name shown in the app', async () => {
    const { sent, session } = await open()
    await type('firstName', 'Ana')
    await type('name', 'Ana C.')
    await save()
    expect(sent).toEqual([{ firstName: 'Ana', name: 'Ana C.' }])
    expect(session.user!.name).toBe('Ana C.')
    expect(toast.success).toHaveBeenCalled()
  })

  test('changing the gender sends it, and the field then shows its lock', async () => {
    const until = new Date(Date.now() + 60 * 86_400_000).toISOString()
    const { sent } = await open({}, async (body) => ({
      ...PROFILE,
      ...(body as object),
      genderLockedUntil: until,
      name: 'Sammy',
    }))
    ;(one('[data-gender="male"]') as HTMLElement).click()
    await flushPromises()
    await save()
    expect(sent).toEqual([{ gender: 'male' }])
    expect(one('[data-gender="female"]')!.hasAttribute('disabled')).toBe(true)
    expect(one('[data-testid="gender-lock"]')!.textContent).toMatch(/can be changed again on/i)
  })

  test('nothing changed: nothing is sent', async () => {
    const { sent } = await open()
    await save()
    expect(sent).toEqual([])
  })

  test.each([
    ['firstName', '', /enter a name/i],
    ['lastName', 'x'.repeat(51), /50 characters/i],
    ['birthdate', '2020-01-01', /at least 13/i],
  ])('a bad %s is explained and not sent', async (name, value, message) => {
    const { sent } = await open()
    await type(name, value)
    await save()
    expect(sent).toEqual([])
    expect(alerts().join(' ')).toMatch(message)
  })

  test('with no connection it says so and keeps what was typed', async () => {
    await open({}, async () => {
      throw new NetworkError()
    })
    await type('firstName', 'Ana')
    await save()
    expect(alerts().join(' ')).toMatch(/connection/i)
    expect(input('firstName').value).toBe('Ana')
  })

  test('a lock the server reports is explained', async () => {
    await open({}, async () => {
      throw new ApiError('field_locked', 409, 'Your gender can be changed again on 2027-02-27')
    })
    ;(one('[data-gender="male"]') as HTMLElement).click()
    await flushPromises()
    await save()
    expect(alerts().join(' ')).toMatch(/can be changed again/i)
  })
})

describe('the 60-day lock (scenarios 21 and 22; FR-074c)', () => {
  const until = new Date(Date.now() + 20 * 86_400_000)

  test('a locked gender cannot be changed, and says when it can again', async () => {
    await open({ genderLockedUntil: until.toISOString() })
    for (const gender of ['male', 'female', 'unspecified'])
      expect(one(`[data-gender="${gender}"]`)!.hasAttribute('disabled'), gender).toBe(true)
    const note = one('[data-testid="gender-lock"]')!.textContent!
    expect(note).toMatch(/can be changed again on/i)
    expect(note).toContain(String(until.getFullYear()))
  })

  test('a locked birthdate cannot be changed, and the other fields still can', async () => {
    await open({ birthdateLockedUntil: until.toISOString() })
    expect(input('birthdate').disabled).toBe(true)
    expect(one('[data-testid="birthdate-lock"]')).not.toBeNull()
    expect(input('firstName').disabled).toBe(false)
    expect(one('[data-gender="male"]')!.hasAttribute('disabled')).toBe(false)
  })

  test('with no lock, both can be changed right away', async () => {
    await open()
    expect(input('birthdate').disabled).toBe(false)
    expect(one('[data-testid="gender-lock"]')).toBeNull()
    expect(one('[data-testid="birthdate-lock"]')).toBeNull()
  })
})
