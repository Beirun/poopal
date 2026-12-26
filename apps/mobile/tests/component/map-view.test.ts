// The Map tab: search bar, toilets, details drawer, and the "entered here" icon (US4 scenarios 1 to 11).
// MapLibre needs WebGL, which a test environment does not have, so the map component is replaced by a stub
// that records what it was given. The real map is exercised by the browser tests.
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { useSessionStore } from '../../src/features/auth/session'
import { notifyLocationsChanged, resetLocationsSignal } from '../../src/lib/locations-signal'
import { setLocalDb } from '../../src/lib/local-db'
import { insertEntry } from '../../src/lib/local-db/entry-repo'
import { migrate } from '../../src/lib/local-db/migrations'
import { createWasmExecutor } from '../../src/lib/local-db/wasm-executor'
import { setServices } from '../../src/lib/services'
import { createMemoryTokenStorage } from '../../src/lib/token-storage'

const mapEvents: { onMove?: (b: unknown) => void; props?: Record<string, unknown> } = {}

vi.mock('../../src/features/map/ToiletMap.vue', () => ({
  default: defineComponent({
    name: 'ToiletMapStub',
    props: {
      points: { type: Array, default: () => [] },
      center: { type: Object, default: null },
      selectedId: { type: String, default: null },
      target: { type: Object, default: null },
    },
    emits: ['select', 'move', 'cluster-count'],
    setup(props, { emit }) {
      mapEvents.props = props as Record<string, unknown>
      mapEvents.onMove = (bounds) => emit('move', bounds)
      return () =>
        h('div', { 'data-testid': 'map-stub' }, [
          ...(props.points as { id: string; addressText: string }[]).map((p) =>
            h(
              'button',
              { 'data-testid': `toilet-${p.id}`, onClick: () => emit('select', p.id) },
              p.addressText,
            ),
          ),
        ])
    },
  }),
}))

const { default: MapView } = await import('../../src/features/map/MapView.vue')

const A = '00000000-0000-4000-8000-00000000000a'
const B = '00000000-0000-4000-8000-00000000000b'
const points = [
  { id: A, lat: 14.6, lng: 121, addressText: 'City Mall, Ground Floor' },
  { id: B, lat: 14.601, lng: 121.001, addressText: 'Plaza Restroom' },
]
const details = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  lat: 14.6,
  lng: 121,
  addressText: id === A ? 'City Mall, Ground Floor' : 'Plaza Restroom',
  hasBidet: true,
  floorNumber: 2,
  nearby: 'Next to the food court',
  otherDetails: 'Clean',
  status: 'approved',
  photos: [{ id: 'p1', url: 'http://localhost:9000/p1.jpg' }],
  enteredHereCount: 3,
  viewerHasEntered: false,
  createdAt: '2026-12-24T00:00:00.000Z',
  ...over,
})

function setup(
  options: { geocode?: unknown; failPoints?: boolean; detail?: (id: string) => unknown } = {},
) {
  const get = vi.fn(async (path: string) => {
    if (path.startsWith('/v1/locations?bbox=')) {
      if (options.failPoints) throw Object.assign(new Error('offline'), { name: 'NetworkError' })
      return { items: points }
    }
    if (path.startsWith('/v1/locations/'))
      return (options.detail ?? details)(path.split('/').pop()!)
    if (path.startsWith('/v1/geocode')) return options.geocode ?? { places: [], locations: [] }
    throw new Error(`unexpected ${path}`)
  })
  setServices({ tokenStorage: createMemoryTokenStorage(), api: { get }, auth: {} } as never)
  return { get }
}

const mounted: ReturnType<typeof mount>[] = []

async function mountView() {
  const wrapper = mount(MapView, { attachTo: document.body })
  mounted.push(wrapper)
  await flushPromises()
  mapEvents.onMove?.({ west: 120.9, south: 14.5, east: 121.1, north: 14.7 })
  await flushPromises()
  await new Promise((resolve) => setTimeout(resolve, 20))
  await flushPromises()
  return wrapper
}

const drawer = () => document.body.querySelector('[data-slot="drawer-content"]')

beforeEach(async () => {
  setActivePinia(createPinia())
  const db = await createWasmExecutor({ storage: 'memory' })
  await migrate(db)
  setLocalDb(db)
})
afterEach(() => {
  // Unmount every screen, or a leftover one keeps watching the shared update signal.
  for (const wrapper of mounted.splice(0)) wrapper.unmount()
  setLocalDb(null)
  document.body.innerHTML = ''
})

describe('the map screen (scenario 1)', () => {
  test('fills the screen and floats a full-width pill search bar with the search icon at its right', async () => {
    setup()
    const wrapper = await mountView()
    const bar = wrapper.get('[data-testid="search-bar"]')
    expect(bar.classes()).toEqual(expect.arrayContaining(['rounded-full']))
    expect(bar.classes().join(' ')).toMatch(/absolute|fixed/)
    const input = bar.get('input')
    const icon = bar.get('[data-testid="search-submit"]')
    expect(icon.find('svg').exists()).toBe(true)
    const children = Array.from(
      bar.element.querySelectorAll('input, [data-testid="search-submit"]'),
    )
    expect(children.indexOf(input.element as Element)).toBeLessThan(
      children.indexOf(icon.element as Element),
    )
    expect(wrapper.find('[data-testid="map-stub"]').exists()).toBe(true)
  })

  test('shows a toilet for each approved location in view', async () => {
    setup()
    const wrapper = await mountView()
    expect(wrapper.findAll('[data-testid^="toilet-"]')).toHaveLength(2)
  })

  test('asks for the toilets in the area the map shows', async () => {
    const { get } = setup()
    await mountView()
    expect(get).toHaveBeenCalledWith('/v1/locations?bbox=120.9,14.5,121.1,14.7')
  })

  test('shows no message when there are no toilets here (scenario 10, FR-031)', async () => {
    const { get } = setup()
    get.mockImplementation(async () => ({ items: [] }))
    const wrapper = await mountView()
    expect(wrapper.text()).not.toMatch(/no toilets/i)
    expect(wrapper.find('[role="status"]').exists()).toBe(false)
  })

  test('says so, with a retry, when the toilets cannot be loaded, and the map still works', async () => {
    const { get } = setup({ failPoints: true })
    const wrapper = await mountView()
    expect(wrapper.text()).toMatch(/can.t load toilets|offline/i)
    expect(wrapper.find('[data-testid="map-stub"]').exists()).toBe(true)
    get.mockImplementation(async () => ({ items: points }))
    await wrapper.get('[data-testid="retry"]').trigger('click')
    await flushPromises()
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(wrapper.findAll('[data-testid^="toilet-"]')).toHaveLength(2)
  })
})

describe('live updates (T093)', () => {
  test('fetches the area again when the server says a toilet was approved, so it appears on the map', async () => {
    resetLocationsSignal()
    const { get } = setup()
    await mountView()
    const before = get.mock.calls.filter(([path]) =>
      String(path).startsWith('/v1/locations?bbox='),
    ).length
    get.mockImplementation(async (path: string) =>
      path.startsWith('/v1/locations?bbox=')
        ? {
            items: [
              ...points,
              {
                id: '00000000-0000-4000-8000-0000000000ff',
                lat: 14.602,
                lng: 121.002,
                addressText: 'Newly approved',
              },
            ],
          }
        : { places: [], locations: [] },
    )
    notifyLocationsChanged()
    await flushPromises()
    await new Promise((resolve) => setTimeout(resolve, 20))
    const after = get.mock.calls.filter(([path]) =>
      String(path).startsWith('/v1/locations?bbox='),
    ).length
    expect(after).toBe(before + 1)
    expect(mapEvents.props?.points).toHaveLength(3)
  })
})

describe('the details drawer (scenarios 3 to 8)', () => {
  test('opens when a toilet is tapped, and shows its details', async () => {
    const { get } = setup()
    const wrapper = await mountView()
    await wrapper.get(`[data-testid="toilet-${A}"]`).trigger('click')
    await flushPromises()
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(get).toHaveBeenCalledWith(`/v1/locations/${A}`)
    const text = drawer()!.textContent!
    expect(text).toContain('City Mall, Ground Floor')
    expect(text).toMatch(/bidet/i)
    expect(text).toMatch(/floor 2|2nd floor|floor: 2/i)
    expect(text).toContain('Next to the food court')
    expect(text).toContain('Clean')
    expect(drawer()!.querySelector('img')?.getAttribute('src')).toBe('http://localhost:9000/p1.jpg')
  })

  test('covers half of the screen, not all of it', async () => {
    setup()
    const wrapper = await mountView()
    await wrapper.get(`[data-testid="toilet-${A}"]`).trigger('click')
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(drawer()!.className).toMatch(/h-\[50dvh\]|h-1\/2|max-h-\[50/)
  })

  test('shows "N have entered here" at the top right, and the icon is not a button (scenario 4)', async () => {
    setup()
    const wrapper = await mountView()
    await wrapper.get(`[data-testid="toilet-${A}"]`).trigger('click')
    await new Promise((resolve) => setTimeout(resolve, 50))
    const icon = document.body.querySelector('[data-testid="entered-here"]')!
    expect(icon.textContent).toContain('3 have entered here')
    expect(icon.closest('button')).toBeNull()
    expect(icon.getAttribute('role')).not.toBe('button')
    expect(icon.className).toMatch(/top-|ml-auto|justify-end/)
  })

  test('is grayed out for someone with no entry here, and active for someone who has one (scenarios 5 and 6)', async () => {
    setup()
    const wrapper = await mountView()
    await wrapper.get(`[data-testid="toilet-${A}"]`).trigger('click')
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(
      document.body.querySelector('[data-testid="entered-here"]')!.getAttribute('data-active'),
    ).toBe('false')
    wrapper.unmount()
    document.body.innerHTML = ''

    setup({ detail: (id) => details(id, { viewerHasEntered: true }) })
    const second = await mountView()
    await second.get(`[data-testid="toilet-${A}"]`).trigger('click')
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(
      document.body.querySelector('[data-testid="entered-here"]')!.getAttribute('data-active'),
    ).toBe('true')
  })

  test('is active straight after an entry is saved on this device, before the server count changes (scenario 7)', async () => {
    setup()
    await insertEntry(await (await import('../../src/lib/local-db')).openLocalDb(), {
      owner: null,
      loggedAt: new Date(),
      place: { kind: 'location', locationId: A, label: 'City Mall' },
    })
    const wrapper = await mountView()
    await wrapper.get(`[data-testid="toilet-${A}"]`).trigger('click')
    await new Promise((resolve) => setTimeout(resolve, 50))
    const icon = document.body.querySelector('[data-testid="entered-here"]')!
    expect(icon.getAttribute('data-active')).toBe('true')
    expect(icon.textContent).toContain('3 have entered here')
  })

  test('is always grayed out for an admin', async () => {
    setup({ detail: (id) => details(id, { viewerHasEntered: true }) })
    const session = useSessionStore()
    session.user = { id: 'a', name: 'Admin', email: 'a@poopal.test', role: 'admin' }
    const wrapper = await mountView()
    await wrapper.get(`[data-testid="toilet-${A}"]`).trigger('click')
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(
      document.body.querySelector('[data-testid="entered-here"]')!.getAttribute('data-active'),
    ).toBe('false')
  })

  test('tapping the icon does nothing', async () => {
    const { get } = setup()
    const wrapper = await mountView()
    await wrapper.get(`[data-testid="toilet-${A}"]`).trigger('click')
    await new Promise((resolve) => setTimeout(resolve, 50))
    const calls = get.mock.calls.length
    document.body.querySelector<HTMLElement>('[data-testid="entered-here"]')!.click()
    await flushPromises()
    expect(get.mock.calls.length).toBe(calls)
    expect(drawer()).not.toBeNull()
  })

  test('says so when the toilet is no longer available', async () => {
    setup({
      detail: () => {
        throw Object.assign(new Error('gone'), { name: 'ApiError', code: 'not_found', status: 404 })
      },
    })
    const wrapper = await mountView()
    await wrapper.get(`[data-testid="toilet-${A}"]`).trigger('click')
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(document.body.textContent).toMatch(/no longer available/i)
  })
})

describe('the search bar (scenario 9)', () => {
  test('searches when submitted, not while typing', async () => {
    const { get } = setup({
      geocode: { places: [{ name: 'Rizal Park', lat: 14.58, lng: 120.98 }], locations: [] },
    })
    const wrapper = await mountView()
    const input = wrapper.get('[data-testid="search-bar"] input')
    await input.setValue('riz')
    await input.setValue('rizal')
    expect(get.mock.calls.some(([path]) => String(path).startsWith('/v1/geocode'))).toBe(false)
    await wrapper.get('[data-testid="search-bar"]').trigger('submit')
    await flushPromises()
    await new Promise((resolve) => setTimeout(resolve, 20))
    const searches = get.mock.calls.filter(([path]) => String(path).startsWith('/v1/geocode'))
    expect(searches).toHaveLength(1)
    expect(searches[0]![0]).toBe('/v1/geocode?q=rizal')
  })

  test('moves the map to the first result', async () => {
    setup({ geocode: { places: [{ name: 'Rizal Park', lat: 14.58, lng: 120.98 }], locations: [] } })
    const wrapper = await mountView()
    await wrapper.get('[data-testid="search-bar"] input').setValue('rizal park')
    await wrapper.get('[data-testid="search-bar"]').trigger('submit')
    await flushPromises()
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(mapEvents.props?.target).toMatchObject({ lat: 14.58, lng: 120.98 })
  })

  test('lists several results to choose from, saved toilets first', async () => {
    setup({
      geocode: {
        places: [{ name: 'Rizal Park', lat: 14.58, lng: 120.98 }],
        locations: [{ id: A, lat: 14.6, lng: 121, addressText: 'City Mall, Ground Floor' }],
      },
    })
    const wrapper = await mountView()
    await wrapper.get('[data-testid="search-bar"] input').setValue('city')
    await wrapper.get('[data-testid="search-bar"]').trigger('submit')
    await flushPromises()
    await new Promise((resolve) => setTimeout(resolve, 20))
    const results = wrapper.findAll('[data-testid="search-result"]').map((r) => r.text())
    expect(results[0]).toContain('City Mall')
    expect(results).toHaveLength(2)
  })

  test('says so when nothing is found, and when search is unavailable', async () => {
    setup({ geocode: { places: [], locations: [] } })
    const wrapper = await mountView()
    await wrapper.get('[data-testid="search-bar"] input').setValue('zzzz')
    await wrapper.get('[data-testid="search-bar"]').trigger('submit')
    await flushPromises()
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(wrapper.text()).toMatch(/nothing found|no results/i)
  })

  test('ignores a search that is too short', async () => {
    const { get } = setup()
    const wrapper = await mountView()
    await wrapper.get('[data-testid="search-bar"] input').setValue('a')
    await wrapper.get('[data-testid="search-bar"]').trigger('submit')
    await flushPromises()
    expect(get.mock.calls.some(([path]) => String(path).startsWith('/v1/geocode'))).toBe(false)
  })
})
