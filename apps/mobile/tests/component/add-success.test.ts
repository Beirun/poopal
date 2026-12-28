// Submitting a toilet: what happens when it works, and when it does not (US5 scenarios 6, 7, and 10; FR-045, FR-047).
// The map is a stub, since MapLibre needs WebGL. The API is a fake that records what it was sent.
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { createMemoryHistory } from 'vue-router'
import { useSessionStore } from '../../src/features/auth/session'
import { useAddFlow } from '../../src/features/map/add-flow'
import { ApiError, NetworkError } from '../../src/lib/api-client'
import { setLocalDb } from '../../src/lib/local-db'
import { migrate } from '../../src/lib/local-db/migrations'
import { createWasmExecutor } from '../../src/lib/local-db/wasm-executor'
import { setServices } from '../../src/lib/services'
import { createMemoryTokenStorage } from '../../src/lib/token-storage'
import { useChrome } from '../../src/stores/chrome'
import { createAppRouter } from '../../src/router'

const mapEvents: {
  tap?: (p: { lat: number; lng: number }) => void
  props?: Record<string, unknown>
} = {}
vi.mock('../../src/features/map/ToiletMap.vue', () => ({
  default: defineComponent({
    name: 'ToiletMapStub',
    props: {
      points: { type: Array, default: () => [] },
      center: { type: Object, default: null },
      selectedId: { type: String, default: null },
      target: { type: Object, default: null },
      pin: { type: Object, default: null },
      pinning: { type: Boolean, default: false },
    },
    emits: ['select', 'move', 'tap'],
    setup(props, { emit }) {
      mapEvents.props = props as Record<string, unknown>
      mapEvents.tap = (p) => emit('tap', p)
      return () => h('div', { 'data-testid': 'map-stub' })
    },
  }),
}))

const toast = { success: vi.fn(), error: vi.fn() }
vi.mock('vue-sonner', async (original) => ({
  ...(await original<typeof import('vue-sonner')>()),
  toast,
}))

const { default: MapView } = await import('../../src/features/map/MapView.vue')

const mounted: ReturnType<typeof mount>[] = []
const created = {
  id: '00000000-0000-4000-8000-0000000000aa',
  lat: 14.6,
  lng: 121,
  addressText: 'Somewhere',
  hasBidet: false,
  status: 'pending',
  photos: [],
  enteredHereCount: 0,
  viewerHasEntered: false,
  createdAt: '2026-12-24T00:00:00.000Z',
}

function setup(
  post: (path: string, body?: unknown) => Promise<unknown>,
  role: 'user' | 'admin' = 'user',
) {
  // Like the real server, this one counts only the suggestions that were saved.
  let saved = 0
  const get = vi.fn(async (path: string) => {
    if (path.startsWith('/v1/me'))
      return {
        id: 'u1',
        name: 'U',
        email: 'u@poopal.test',
        role,
        suggestions: { pending: saved, limit: role === 'admin' ? null : 5 },
      }
    return { items: [], places: [], locations: [] }
  })
  const savingPost = async (path: string, body?: unknown) => {
    const result = await post(path, body)
    saved += 1
    return result
  }
  const api = { get, post: vi.fn(savingPost) }
  setServices({ tokenStorage: createMemoryTokenStorage(), api, auth: {} } as never)
  const session = useSessionStore()
  session.user = { id: 'u1', name: 'U', email: 'u@poopal.test', role }
  session.suggestions = { pending: 0, limit: role === 'admin' ? null : 5 }
  const router = createAppRouter(createMemoryHistory())
  const wrapper = mount(MapView, {
    attachTo: document.body,
    global: { plugins: [router] },
  })
  mounted.push(wrapper)
  return { wrapper, api, session, flow: useAddFlow(), chrome: useChrome() }
}

const q = (selector: string) => document.body.querySelector<HTMLElement>(selector)
const button = (label: RegExp) =>
  Array.from(document.body.querySelectorAll('button')).find((b) => label.test(b.textContent ?? ''))!
const settle = async () => {
  await flushPromises()
  await new Promise((r) => setTimeout(r, 60))
  await flushPromises()
}

/** Goes through the first steps: start, pin, confirm, so the form is open. */
async function toForm(flow: ReturnType<typeof useAddFlow>) {
  flow.start()
  mapEvents.tap!({ lat: 14.6, lng: 121 })
  await nextTick()
  flow.confirmPin()
  await settle()
}
const submit = async () => {
  button(/^Add Location$/).click()
  await settle()
}

beforeEach(async () => {
  setActivePinia(createPinia())
  toast.success.mockClear()
  toast.error.mockClear()
  const db = await createWasmExecutor({ storage: 'memory' })
  await migrate(db)
  setLocalDb(db)
})
afterEach(() => {
  for (const wrapper of mounted.splice(0)) wrapper.unmount()
  setLocalDb(null)
  document.body.innerHTML = ''
})

describe('opening the form (scenario 4)', () => {
  test('confirming the pin opens the full-screen form over the map', async () => {
    const { flow } = setup(async () => created)
    await toForm(flow)
    expect(flow.state).toBe('form')
    expect(q('[data-slot="drawer-content"]')?.className).toMatch(/h-dvh/)
    expect(q('[data-slot="drawer-title"]')?.textContent).toMatch(/add a toilet/i)
  })

  test('closing the form goes back to the pin, keeping it, with the controls still hidden', async () => {
    const { flow, chrome } = setup(async () => created)
    await toForm(flow)
    document
      .querySelector('[data-slot="drawer-content"]')!
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await settle()
    expect(flow.state).toBe('pinned')
    expect(flow.pin).toEqual({ lat: 14.6, lng: 121 })
    expect(chrome.tabBarHidden).toBe(true)
  })
})

describe('when it works (scenario 6)', () => {
  test('sends the suggestion to the API with the pin and what was entered', async () => {
    const { flow, api } = setup(async () => created)
    await toForm(flow)
    await submit()
    expect(api.post).toHaveBeenCalledTimes(1)
    const [path, body] = api.post.mock.calls[0]!
    expect(path).toBe('/v1/locations')
    expect(body).toMatchObject({ lat: 14.6, lng: 121, hasBidet: false, photoIds: [] })
  })

  test('the form closes and a toast says it was submitted for approval', async () => {
    const { flow } = setup(async () => created)
    await toForm(flow)
    await submit()
    expect(toast.success).toHaveBeenCalledTimes(1)
    expect(String(toast.success.mock.calls[0]![0])).toMatch(/submitted for approval/i)
    expect(q('[data-slot="drawer-content"]')).toBeNull()
  })

  test('the flow ends, the pin goes, and every control comes back', async () => {
    const { flow, chrome } = setup(async () => created)
    await toForm(flow)
    await submit()
    expect(flow.state).toBe('idle')
    expect(flow.pin).toBeNull()
    expect(chrome.tabBarHidden).toBe(false)
    expect(q('[data-testid="search-bar"]')?.getAttribute('data-hidden')).toBe('false')
    expect(q('[data-testid="add-button"]')?.getAttribute('data-hidden')).toBe('false')
    expect(q('[data-testid="pin-prompt"]')).toBeNull()
    expect(mapEvents.props?.pin).toBeNull()
  })

  test('the new suggestion is not drawn on the map, since it is not approved yet (scenario 7)', async () => {
    const { flow } = setup(async () => created)
    await toForm(flow)
    await submit()
    expect(mapEvents.props?.points).toEqual([])
  })

  test('the number waiting goes up straight away, so the add button is right before the live update arrives', async () => {
    const { flow, session } = setup(async () => created)
    await toForm(flow)
    await submit()
    expect(session.suggestions.pending).toBe(1)
  })

  test('asks the server for the real number too, in case the guess was off', async () => {
    const { flow, api } = setup(async () => created)
    await toForm(flow)
    await submit()
    expect(api.get).toHaveBeenCalledWith('/v1/me')
  })

  test('an admin’s toilet is approved at once, and the toast says so', async () => {
    const { flow, session } = setup(async () => ({ ...created, status: 'approved' }), 'admin')
    await toForm(flow)
    await submit()
    expect(String(toast.success.mock.calls[0]![0])).toMatch(/added|on the map/i)
    expect(String(toast.success.mock.calls[0]![0])).not.toMatch(/approval/i)
    expect(session.suggestions.limit).toBeNull()
  })

  test('the next suggestion starts with an empty form', async () => {
    const { flow } = setup(async () => created)
    await toForm(flow)
    const nearby = q('[name="nearby"]') as HTMLInputElement
    nearby.value = 'First one'
    nearby.dispatchEvent(new Event('input', { bubbles: true }))
    await submit()
    await toForm(flow)
    expect((q('[name="nearby"]') as HTMLInputElement).value).toBe('')
  })
})

describe('only one suggestion per tap (FR-047)', () => {
  test('tapping Add Location twice quickly sends it once', async () => {
    let release!: () => void
    const { flow, api } = setup(() => new Promise((resolve) => (release = () => resolve(created))))
    await toForm(flow)
    button(/^Add Location$/).click()
    await nextTick()
    button(/Adding/).click()
    button(/Adding/).click()
    release()
    await settle()
    expect(api.post).toHaveBeenCalledTimes(1)
  })

  test('while it is being sent, the flow cannot be cancelled', async () => {
    let release!: () => void
    const { flow } = setup(() => new Promise((resolve) => (release = () => resolve(created))))
    await toForm(flow)
    button(/^Add Location$/).click()
    await nextTick()
    flow.cancel()
    expect(flow.state).toBe('submitting')
    release()
    await settle()
    expect(flow.state).toBe('idle')
  })
})

describe('when it fails (scenario 10)', () => {
  test.each([
    [
      'the connection is down',
      async () => Promise.reject(new NetworkError()),
      /connection|offline/i,
    ],
    [
      'the server is unreachable',
      async () => Promise.reject(new Error('Failed to fetch')),
      /try again/i,
    ],
    [
      'the limit was reached on another device',
      async () => Promise.reject(new ApiError('suggestion_limit_reached', 409, 'limit')),
      /5 suggestions|limit|waiting/i,
    ],
    [
      'the server refuses the input',
      async () => Promise.reject(new ApiError('validation_failed', 422, 'floor')),
      /check|try again/i,
    ],
    [
      'the session ended',
      async () => Promise.reject(new ApiError('unauthenticated', 401, 'sign in')),
      /sign in/i,
    ],
  ])('when %s, the form stays open with an explanation', async (_label, post, message) => {
    const { flow } = setup(post)
    await toForm(flow)
    const nearby = q('[name="nearby"]') as HTMLInputElement
    nearby.value = 'Beside the lift'
    nearby.dispatchEvent(new Event('input', { bubbles: true }))
    await submit()
    expect(flow.state).toBe('form')
    expect(q('[data-slot="drawer-content"]')).not.toBeNull()
    const alerts = Array.from(document.body.querySelectorAll('[role="alert"]'))
      .map((a) => a.textContent)
      .join(' ')
    expect(alerts).toMatch(message)
    expect((q('[name="nearby"]') as HTMLInputElement).value).toBe('Beside the lift')
    expect(toast.success).not.toHaveBeenCalled()
  })

  test('the pin and the hidden controls are kept, so nothing the user chose is lost', async () => {
    const { flow, chrome } = setup(async () => Promise.reject(new NetworkError()))
    await toForm(flow)
    await submit()
    expect(flow.pin).toEqual({ lat: 14.6, lng: 121 })
    expect(chrome.tabBarHidden).toBe(true)
  })

  test('the user can try again, and it works', async () => {
    let fail = true
    const { flow, api } = setup(async () => {
      if (fail) throw new NetworkError()
      return created
    })
    await toForm(flow)
    await submit()
    expect(flow.state).toBe('form')
    fail = false
    await submit()
    expect(flow.state).toBe('idle')
    expect(api.post).toHaveBeenCalledTimes(2)
    expect(toast.success).toHaveBeenCalledTimes(1)
  })

  test('a failed attempt does not change the number waiting', async () => {
    const { flow, session } = setup(async () => Promise.reject(new NetworkError()))
    await toForm(flow)
    await submit()
    expect(session.suggestions.pending).toBe(0)
  })

  test('a limit error updates the number waiting from the server, so the add button grays out', async () => {
    const { flow, api, session } = setup(async () =>
      Promise.reject(new ApiError('suggestion_limit_reached', 409, 'limit')),
    )
    api.get.mockImplementation(async (path: string) =>
      path.startsWith('/v1/me')
        ? {
            id: 'u1',
            name: 'U',
            email: 'u@poopal.test',
            role: 'user',
            suggestions: { pending: 5, limit: 5 },
          }
        : { items: [], places: [], locations: [] },
    )
    await toForm(flow)
    await submit()
    expect(session.suggestions.pending).toBe(5)
    expect(session.atSuggestionLimit).toBe(true)
  })
})
