// Suggestion History in the Settings tab (US10; FR-052e to FR-052h).
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { createMemoryHistory } from 'vue-router'

// MapLibre needs WebGL, which the test environment lacks.
vi.mock('../../src/features/map/PinMap.vue', () => ({
  default: defineComponent({ name: 'PinMapStub', setup: () => () => h('div') }),
}))
// The Map tab is only navigated to here, never shown.
vi.mock('../../src/features/map/MapView.vue', () => ({
  default: defineComponent({ name: 'MapViewStub', setup: () => () => h('div') }),
}))

const { useSessionStore } = await import('../../src/features/auth/session')
const { setServices } = await import('../../src/lib/services')
const { createMemoryTokenStorage } = await import('../../src/lib/token-storage')
const { createAppRouter } = await import('../../src/router')
const { default: SuggestionHistoryView } =
  await import('../../src/features/settings/SuggestionHistoryView.vue')

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const now = new Date()
/** A minute past the start of a local day, `daysAgo` days back, so the day never depends on the hour. */
const item = (n: number, status: string, daysAgo: number) => ({
  id: id(n),
  addressText: `Toilet number ${n}`,
  status,
  lat: 14.6 + n / 1000,
  lng: 121,
  createdAt: new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - daysAgo,
    0,
    1,
  ).toISOString(),
})
const details = (n: number, status: string) => ({
  id: id(n),
  lat: 14.6 + n / 1000,
  lng: 121,
  addressText: `Toilet number ${n}`,
  hasBidet: true,
  floorNumber: 1,
  nearby: null,
  otherDetails: null,
  status,
  photos: [],
  enteredHereCount: 0,
  viewerHasEntered: false,
  createdAt: now.toISOString(),
})

const mounted: ReturnType<typeof mount>[] = []
const one = (selector: string) => document.body.querySelector<HTMLElement>(selector)
const all = (selector: string) => Array.from(document.body.querySelectorAll<HTMLElement>(selector))

async function open(items: unknown[], path = '/settings/suggestions') {
  const get = vi.fn(async (url: string) => {
    if (url === '/v1/me/suggestions') return { items }
    const n = Number(url.slice(-12))
    const found = (items as { id: string; status: string }[]).find((i) => i.id === id(n))
    return details(n, found?.status ?? 'pending')
  })
  setServices({
    tokenStorage: createMemoryTokenStorage(),
    api: { get, post: vi.fn(), put: vi.fn(), delete: vi.fn() },
    auth: {},
  } as never)
  useSessionStore().user = { id: 'u1', name: 'Sam', email: 'sam@poopal.test', role: 'user' }
  const router = createAppRouter(createMemoryHistory())
  await router.push('/settings')
  await router.push(path)
  const wrapper = mount(SuggestionHistoryView, {
    global: { plugins: [router] },
    attachTo: document.body,
  })
  mounted.push(wrapper)
  await flushPromises()
  return { wrapper, router, get }
}

beforeEach(() => setActivePinia(createPinia()))
afterEach(() => {
  for (const wrapper of mounted.splice(0)) wrapper.unmount()
  document.body.innerHTML = ''
})

describe('the list (scenarios 1 to 3)', () => {
  const items = [item(1, 'pending', 0), item(2, 'approved', 1), item(3, 'disapproved', 10)]

  test('has a title and a way back to Settings', async () => {
    await open(items)
    expect(one('h1')!.textContent?.trim()).toBe('Suggestion History')
    expect(one('a[aria-label="Back to Settings"]')!.getAttribute('href')).toBe('/settings')
  })

  test('lists every suggestion, newest first, grouped by day with a label for each day', async () => {
    await open(items)
    expect(all('[data-testid="history-row-text"]').map((r) => r.textContent?.trim())).toEqual([
      'Toilet number 1',
      'Toilet number 2',
      'Toilet number 3',
    ])
    const labels = all('[data-testid="day-label"]').map((l) => l.textContent?.trim())
    expect(labels.slice(0, 2)).toEqual(['Today', 'Yesterday'])
    expect(labels).toHaveLength(3)
  })

  test('each row has a pill reading Pending, Approved, or Disapproved', async () => {
    await open(items)
    expect(all('[data-testid="row-status"]').map((p) => p.textContent?.trim())).toEqual([
      'Pending',
      'Approved',
      'Disapproved',
    ])
  })

  test('the day at the top is pinned and opens the jump to menu, with First suggestion (FR-052f)', async () => {
    await open(items)
    // Which day is pinned depends on the layout, which the browser tests check.
    const jump = one('[data-testid="jump-to"]')!
    jump.click()
    await flushPromises()
    const menu = one('[data-testid="jump-menu"]')!
    expect(menu.textContent).toContain('Last week')
    expect(menu.textContent).toContain('Last month')
    expect(menu.textContent).toContain('First suggestion')
    expect(menu.textContent).not.toContain('First entry')
  })
})

describe('details and View in Map (scenarios 5 to 7)', () => {
  test('tapping a row slides in its details, with the pill and View in Map', async () => {
    await open([item(1, 'approved', 0)])
    one('[data-testid="history-row"]')!.click()
    await flushPromises()
    expect(one('[data-testid="details-slide"]')).not.toBeNull()
    expect(one('[data-testid="details-status"]')!.textContent?.trim()).toBe('Approved')
    expect(one('[data-testid="view-in-map"]')).not.toBeNull()
  })

  test('back from the details shows the list again', async () => {
    await open([item(1, 'approved', 0)])
    one('[data-testid="history-row"]')!.click()
    await flushPromises()
    one('button[aria-label="Back to the list"]')!.click()
    await flushPromises()
    expect(one('[data-testid="details-slide"]')).toBeNull()
  })

  test('View in Map opens the Map tab on that pin, and remembers which details to come back to', async () => {
    const { router } = await open([item(1, 'pending', 0)])
    one('[data-testid="history-row"]')!.click()
    await flushPromises()
    one('[data-testid="view-in-map"]')!.click()
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/map')
    expect(router.currentRoute.value.query).toMatchObject({
      view: id(1),
      lat: String(14.6 + 1 / 1000),
      lng: '121',
      from: 'suggestions',
    })
    router.back()
    await flushPromises()
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(router.currentRoute.value.fullPath).toBe(`/settings/suggestions?open=${id(1)}`)
  })

  test('opening with ?open= shows those details straight away', async () => {
    await open([item(1, 'pending', 0)], `/settings/suggestions?open=${id(1)}`)
    expect(one('[data-testid="details-slide"]')).not.toBeNull()
    expect(one('[data-testid="list-details"]')!.textContent).toContain('Toilet number 1')
  })
})

describe('nothing yet (scenario 9)', () => {
  test('says there are no suggestions yet and points to the add button on the Map tab', async () => {
    await open([])
    const empty = one('[data-testid="history-empty"]')!
    expect(empty.textContent).toMatch(/no suggestions yet/i)
    expect(empty.querySelector('[data-testid="empty-mascot"]')).not.toBeNull()
    expect(empty.querySelector('a')!.getAttribute('href')).toBe('/map')
  })
})
