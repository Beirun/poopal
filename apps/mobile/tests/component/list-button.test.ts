// The circular button beside the search bar, and the list it opens from the Map tab (US6 scenarios 1 and 9; T119).
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { useAddFlow } from '../../src/features/map/add-flow'
import { notifyListChanged, resetLocationsSignal } from '../../src/lib/locations-signal'
import { setLocalDb } from '../../src/lib/local-db'
import { migrate } from '../../src/lib/local-db/migrations'
import { createWasmExecutor } from '../../src/lib/local-db/wasm-executor'
import { setServices } from '../../src/lib/services'
import { createMemoryTokenStorage } from '../../src/lib/token-storage'

const stub = (name: string, testid: string) =>
  defineComponent({ name, setup: () => () => h('div', { 'data-testid': testid }) })
vi.mock('../../src/features/map/ToiletMap.vue', () => ({
  default: stub('ToiletMapStub', 'map-stub'),
}))
vi.mock('../../src/features/map/PinMap.vue', () => ({ default: stub('PinMapStub', 'pin-map') }))
const { default: MapView } = await import('../../src/features/map/MapView.vue')

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const listItem = (n: number, status = 'approved') => ({
  id: id(n),
  addressText: `Toilet number ${n}`,
  status,
  lat: 14.6,
  lng: 121,
  voteCount: 0,
  myVote: null,
  isOwn: false,
})
const mounted: ReturnType<typeof mount>[] = []
const one = (selector: string) => document.body.querySelector<HTMLElement>(selector)

function setup(pages: { items: unknown[]; nextCursor: string | null }[]) {
  let served = 0
  const get = vi.fn(async (path: string) => {
    if (path.startsWith('/v1/locations/list')) return pages[Math.min(served++, pages.length - 1)]
    if (path.startsWith('/v1/locations?bbox=')) return { items: [] }
    if (path.startsWith('/v1/locations/'))
      return {
        id: path.split('/').pop(),
        lat: 14.6,
        lng: 121,
        addressText: 'Toilet number 1',
        hasBidet: true,
        status: 'approved',
        photos: [],
        enteredHereCount: 0,
        viewerHasEntered: false,
        createdAt: '2026-12-24T00:00:00.000Z',
      }
    throw new Error(`unexpected ${path}`)
  })
  setServices({ tokenStorage: createMemoryTokenStorage(), api: { get }, auth: {} } as never)
  return { get }
}

async function mountView() {
  const wrapper = mount(MapView, { attachTo: document.body })
  mounted.push(wrapper)
  await flushPromises()
  return wrapper
}

beforeEach(async () => {
  setActivePinia(createPinia())
  resetLocationsSignal()
  const db = await createWasmExecutor({ storage: 'memory' })
  await migrate(db)
  setLocalDb(db)
})
afterEach(() => {
  for (const wrapper of mounted.splice(0)) wrapper.unmount()
  setLocalDb(null)
  document.body.innerHTML = ''
})

describe('the list button (scenario 1)', () => {
  test('is a circle with a name and a toilet with a small person, like the add button (FR-048)', async () => {
    setup([{ items: [], nextCursor: null }])
    const wrapper = await mountView()
    const button = wrapper.get('[data-testid="list-button"]')
    expect(button.classes()).toEqual(expect.arrayContaining(['rounded-full']))
    expect(button.attributes('aria-label')).toBe('Locations')
    expect(button.find('[data-testid="icon-toilet"]').exists()).toBe(true)
    expect(button.find('[data-testid="icon-person"]').exists()).toBe(true)
    expect(button.find('[data-testid="icon-plus"]').exists()).toBe(false)
  })

  test('opens the full-screen list with the rows', async () => {
    const { get } = setup([{ items: [listItem(1), listItem(2, 'pending')], nextCursor: null }])
    const wrapper = await mountView()
    expect(one('[data-slot="drawer-content"]')).toBeNull()
    await wrapper.get('[data-testid="list-button"]').trigger('click')
    await flushPromises()
    expect(one('[data-slot="drawer-content"]')!.className).toContain('h-dvh')
    expect(document.body.querySelectorAll('[data-testid="list-row"]')).toHaveLength(2)
    expect(get).toHaveBeenCalledWith('/v1/locations/list?limit=50')
  })

  test('asks for nothing until it is opened', async () => {
    const { get } = setup([{ items: [], nextCursor: null }])
    await mountView()
    expect(get.mock.calls.some(([p]) => String(p).startsWith('/v1/locations/list'))).toBe(false)
  })

  test('works without signing in (scenario 9)', async () => {
    setup([{ items: [listItem(1)], nextCursor: null }])
    const wrapper = await mountView()
    await wrapper.get('[data-testid="list-button"]').trigger('click')
    await flushPromises()
    one('[data-testid="row-open"]')!.click()
    await flushPromises()
    expect(one('[data-testid="list-details"]')!.textContent).toContain('Toilet number 1')
    expect(one('[data-testid="pin-map"]')).not.toBeNull()
  })

  test('going back and closing leaves the Map tab as it was', async () => {
    setup([{ items: [listItem(1)], nextCursor: null }])
    const wrapper = await mountView()
    await wrapper.get('[data-testid="list-button"]').trigger('click')
    await flushPromises()
    one('[data-testid="row-open"]')!.click()
    await flushPromises()
    one('button[aria-label="Back"]')!.click()
    await flushPromises()
    expect(one('[data-testid="list-row"]')).not.toBeNull()
    document
      .querySelector('[data-slot="drawer-content"]')!
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await flushPromises()
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(one('[data-slot="drawer-content"]')).toBeNull()
    expect(wrapper.find('[data-testid="list-button"]').exists()).toBe(true)
  })

  test('goes away with the search bar while a toilet is being added', async () => {
    setup([{ items: [], nextCursor: null }])
    const wrapper = await mountView()
    const button = wrapper.get('[data-testid="list-button"]')
    expect(button.attributes('data-hidden')).toBe('false')
    useAddFlow().start()
    await flushPromises()
    expect(button.attributes('data-hidden')).toBe('true')
    expect(button.attributes('aria-hidden')).toBe('true')
    expect(button.attributes('tabindex')).toBe('-1')
    expect(button.attributes('inert')).toBeDefined()
  })
})

describe('staying current (scenario 7)', () => {
  test('a decided suggestion leaves the open list within the same screen (FR-049)', async () => {
    setup([
      { items: [listItem(1, 'pending'), listItem(2, 'pending')], nextCursor: null },
      { items: [listItem(2, 'pending')], nextCursor: null },
    ])
    const wrapper = await mountView()
    await wrapper.get('[data-testid="list-button"]').trigger('click')
    await flushPromises()
    expect(one(`[data-id="${id(1)}"]`)).not.toBeNull()
    notifyListChanged()
    await vi.waitFor(() => expect(one(`[data-id="${id(1)}"]`)).toBeNull())
    expect(one(`[data-id="${id(2)}"]`)).not.toBeNull()
  })
})
