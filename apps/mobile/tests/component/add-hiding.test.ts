// While a toilet is being added, the floating controls slide away and a prompt appears (US5 scenarios 1 to 3; FR-040, FR-041).
// MapLibre needs WebGL, so the map is replaced by a stub that can report taps and show what it was told to draw.
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { createMemoryHistory } from 'vue-router'
import { useSessionStore } from '../../src/features/auth/session'
import { useAddFlow } from '../../src/features/map/add-flow'
import { setLocalDb } from '../../src/lib/local-db'
import { migrate } from '../../src/lib/local-db/migrations'
import { createWasmExecutor } from '../../src/lib/local-db/wasm-executor'
import { setServices } from '../../src/lib/services'
import { createMemoryTokenStorage } from '../../src/lib/token-storage'
import { createAppRouter } from '../../src/router'

const mapEvents: {
  tap?: (point: { lat: number; lng: number }) => void
  interact?: () => void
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
    emits: ['select', 'move', 'tap', 'interact'],
    setup(props, { emit }) {
      mapEvents.props = props as Record<string, unknown>
      mapEvents.tap = (point) => emit('tap', point)
      mapEvents.interact = () => emit('interact')
      return () => h('div', { 'data-testid': 'map-stub' })
    },
  }),
}))

const { default: MapView } = await import('../../src/features/map/MapView.vue')

const mounted: ReturnType<typeof mount>[] = []

function setup(who: { signedIn?: boolean; role?: 'user' | 'admin'; pending?: number } = {}) {
  setServices({
    tokenStorage: createMemoryTokenStorage(),
    api: { get: vi.fn(async () => ({ items: [], places: [], locations: [] })) },
    auth: {},
  } as never)
  const session = useSessionStore()
  if (who.signedIn !== false)
    session.user = { id: 'u1', name: 'U', email: 'u@poopal.test', role: who.role ?? 'user' }
  session.suggestions = { pending: who.pending ?? 0, limit: 5 }
  const router = createAppRouter(createMemoryHistory())
  const wrapper = mount(MapView, {
    attachTo: document.body,
    global: { plugins: [router] },
  })
  mounted.push(wrapper)
  return { wrapper, session, flow: useAddFlow() }
}

const hidden = (el: Element | null) => !!el && el.getAttribute('data-hidden') === 'true'
const searchBar = () => document.body.querySelector('[data-testid="search-bar"]')
const addButton = () => document.body.querySelector('[data-testid="add-button"]')
const prompt = () => document.body.querySelector('[data-testid="pin-prompt"]')
const back = () => document.body.querySelector<HTMLElement>('[data-testid="add-back"]')
const pinLocation = () => document.body.querySelector<HTMLElement>('[data-testid="pin-location"]')

beforeEach(async () => {
  setActivePinia(createPinia())
  const db = await createWasmExecutor({ storage: 'memory' })
  await migrate(db)
  setLocalDb(db)
})
afterEach(() => {
  for (const wrapper of mounted.splice(0)) wrapper.unmount()
  setLocalDb(null)
  document.body.innerHTML = ''
})

describe('before adding', () => {
  test('shows the search bar and the add button, and no prompt', async () => {
    setup()
    await flushPromises()
    expect(hidden(searchBar())).toBe(false)
    expect(addButton()).not.toBeNull()
    expect(prompt()).toBeNull()
  })
})

describe('while pinning (scenario 1)', () => {
  test('the search bar and the add button slide away, a prompt asks for a pin, and Back sits at the top left', async () => {
    const { flow } = setup()
    flow.start()
    await nextTick()
    expect(hidden(searchBar())).toBe(true)
    expect(hidden(addButton())).toBe(true)
    expect(prompt()?.textContent?.trim()).toBe('Tap the map to pin a location')
    expect(prompt()?.className).toMatch(/top-1\/2/)
    expect(back()?.className).toMatch(/top-/)
    expect(back()?.className).toMatch(/left-4/)
    expect(pinLocation()).toBeNull()
  })

  test('the prompt goes as soon as the user first touches the map, before any pin (scenario 16)', async () => {
    const { flow } = setup()
    flow.start()
    await nextTick()
    mapEvents.interact!()
    await nextTick()
    expect(prompt()).toBeNull()
    expect(flow.state).toBe('pinning')
  })

  test('hidden controls cannot be tapped or tabbed to', async () => {
    const { flow } = setup()
    flow.start()
    await nextTick()
    const bar = searchBar()!
    expect(bar.getAttribute('aria-hidden')).toBe('true')
    expect((bar as HTMLElement).className).toMatch(/pointer-events-none/)
    expect(bar.querySelectorAll('input:not([tabindex="-1"]):not([disabled])')).toHaveLength(0)
  })

  test('the tab bar goes too, because the app tells it to (FR-040)', async () => {
    const { flow } = setup()
    const { useChrome } = await import('../../src/stores/chrome')
    flow.start()
    await nextTick()
    expect(useChrome().tabBarHidden).toBe(true)
  })

  test('the toilet details and any search results do not stay open over the map', async () => {
    const { flow } = setup()
    flow.start()
    await nextTick()
    expect(document.body.querySelector('[data-slot="drawer-content"]')).toBeNull()
    expect(document.body.querySelector('[aria-label="Search results"]')).toBeNull()
  })
})

describe('pinning (scenario 2)', () => {
  test('a tap on the map places a pin, the prompt goes, and Pin Location appears at the bottom center', async () => {
    const { flow } = setup()
    flow.start()
    mapEvents.tap!({ lat: 14.6, lng: 121 })
    await nextTick()
    expect(flow.pin).toEqual({ lat: 14.6, lng: 121 })
    expect(prompt()).toBeNull()
    expect(pinLocation()?.textContent?.trim()).toBe('Pin Location')
    const bar = pinLocation()?.closest('[data-testid="pin-location-bar"]')
    expect(bar?.className).toMatch(/bottom-/)
    // Full width, inside the side margins (FR-041).
    expect(bar?.className).toMatch(/inset-x-4/)
    expect(pinLocation()?.className).toMatch(/w-full/)
    expect(mapEvents.props?.pin).toEqual({ lat: 14.6, lng: 121 })
  })

  test('Pin Location opens the form (scenario 4)', async () => {
    const { flow } = setup()
    flow.start()
    mapEvents.tap!({ lat: 14.6, lng: 121 })
    await nextTick()
    pinLocation()!.click()
    await nextTick()
    expect(flow.state).toBe('form')
  })

  test('a second tap moves the pin', async () => {
    const { flow } = setup()
    flow.start()
    mapEvents.tap!({ lat: 14.6, lng: 121 })
    mapEvents.tap!({ lat: 14.61, lng: 121.01 })
    await nextTick()
    expect(mapEvents.props?.pin).toEqual({ lat: 14.61, lng: 121.01 })
  })

  test('the map is told it is in pin mode, so it stops opening toilet details when a toilet is tapped', async () => {
    const { flow } = setup()
    expect(mapEvents.props?.pinning).toBe(false)
    flow.start()
    await nextTick()
    expect(mapEvents.props?.pinning).toBe(true)
  })

  test('taps do nothing when the flow is not running', async () => {
    const { flow } = setup()
    mapEvents.tap!({ lat: 14.6, lng: 121 })
    await nextTick()
    expect(flow.pin).toBeNull()
  })
})

describe('cancelling (scenario 3)', () => {
  test('Back ends the flow, drops the pin, and brings every control back', async () => {
    const { flow } = setup()
    flow.start()
    mapEvents.tap!({ lat: 14.6, lng: 121 })
    await nextTick()
    back()!.click()
    await nextTick()
    expect(flow.state).toBe('idle')
    expect(pinLocation()).toBeNull()
    expect(back()).toBeNull()
    expect(hidden(addButton())).toBe(false)
    expect(flow.pin).toBeNull()
    expect(mapEvents.props?.pin).toBeNull()
    expect(hidden(searchBar())).toBe(false)
    expect(prompt()).toBeNull()
    const { useChrome } = await import('../../src/stores/chrome')
    expect(useChrome().tabBarHidden).toBe(false)
  })

  test('leaving the Map tab while adding ends the flow, so the tab bar is never left hidden', async () => {
    const { flow, wrapper } = setup()
    flow.start()
    await nextTick()
    wrapper.unmount()
    mounted.splice(0)
    expect(flow.state).toBe('idle')
    const { useChrome } = await import('../../src/stores/chrome')
    expect(useChrome().tabBarHidden).toBe(false)
  })
})

describe('arriving from the Unpinned Location dialog (US2 scenario 9)', () => {
  test('starts the flow as soon as the map opens, when the dialog asked for it', async () => {
    const { useAddFlowRequest } = await import('../../src/stores/add-flow-request')
    setActivePinia(createPinia())
    useAddFlowRequest().request()
    const { flow } = setup()
    await flushPromises()
    await nextTick()
    expect(flow.state).toBe('pinning')
    expect(hidden(searchBar())).toBe(true)
  })
})

describe('signed out (scenario 9)', () => {
  test('tapping the add button asks to sign in, and the flow does not start', async () => {
    const { flow } = setup({ signedIn: false })
    addButton()!.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    ;(addButton() as HTMLElement).click()
    await flushPromises()
    await nextTick()
    expect(flow.state).toBe('idle')
    expect(document.body.textContent).toMatch(/sign in to add a toilet/i)
    expect(document.body.querySelector('[data-testid="sign-in-prompt"] a')).not.toBeNull()
  })
})
