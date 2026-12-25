// The admin Dashboard: four counts, a line chart, and a bar chart (US8 scenarios 1, 2, 5, 6, 7, 9, 11; FR-059 to FR-068).
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import AdminDashboard from '../../src/features/dashboard/AdminDashboard.vue'
import DashboardView from '../../src/features/dashboard/DashboardView.vue'
import { useSessionStore } from '../../src/features/auth/session'
import { NetworkError } from '../../src/lib/api-client'
import { notifyListChanged, resetLocationsSignal } from '../../src/lib/locations-signal'
import { setServices } from '../../src/lib/services'

type Point = { period: string; value: number }
const days = (n: number, value: (i: number) => number): Point[] =>
  Array.from({ length: n }, (_, i) => ({
    period: `2026-11-${String(i + 1).padStart(2, '0')}`,
    value: value(i),
  }))

let summary: Record<string, unknown>
let registered: Record<string, Point[]>
let active: Record<string, Point[]>
let failing: boolean
const mounted: ReturnType<typeof mount>[] = []

function setup() {
  const get = vi.fn(async (path: string) => {
    if (failing) throw new NetworkError()
    if (path === '/v1/admin/analytics/summary') return summary
    const [route, query] = path.split('?')
    const g = new URLSearchParams(query).get('granularity')!
    const source = route!.endsWith('registered-users') ? registered : active
    return { granularity: g, points: source[g] }
  })
  setServices({ api: { get } } as never)
  return get
}

async function open() {
  const wrapper = mount(AdminDashboard, { attachTo: document.body })
  mounted.push(wrapper)
  await flushPromises()
  return wrapper
}

const text = (wrapper: ReturnType<typeof mount>, id: string) =>
  wrapper.get(`[data-testid="${id}"]`).text()
const series = (wrapper: ReturnType<typeof mount>, id: string) =>
  JSON.parse(wrapper.get(`[data-testid="${id}"]`).attributes('data-series')!) as Point[]
const choose = async (wrapper: ReturnType<typeof mount>, group: string, label: string) => {
  const button = wrapper.findAll(`[data-testid="${group}"] button`).find((b) => b.text() === label)!
  await button.trigger('click')
  await flushPromises()
}

beforeEach(() => {
  setActivePinia(createPinia())
  resetLocationsSignal()
  failing = false
  summary = {
    activeUsersToday: 12,
    newUsersToday: 3,
    totalLocations: 48,
    pendingLocations: 7,
    asOf: '2026-12-24T10:00:00.000Z',
  }
  registered = {
    day: days(30, (i) => 100 + i),
    month: Array.from({ length: 12 }, (_, i) => ({ period: `2026-${i + 1}`, value: 10 * i })),
    year: [
      { period: '2025', value: 40 },
      { period: '2026', value: 140 },
    ],
  }
  active = {
    day: days(30, (i) => (i % 4 === 0 ? 0 : i)),
    month: Array.from({ length: 12 }, (_, i) => ({ period: `2026-${i + 1}`, value: i })),
    year: [
      { period: '2025', value: 20 },
      { period: '2026', value: 90 },
    ],
  }
})
afterEach(() => {
  vi.useRealTimers()
  for (const wrapper of mounted.splice(0)) wrapper.unmount()
  document.body.innerHTML = ''
})

describe('the four counts (scenario 2)', () => {
  test('shows users active today, new users today, total locations, and suggested locations', async () => {
    setup()
    const wrapper = await open()
    expect(text(wrapper, 'stat-active-today')).toContain('Users active today')
    expect(text(wrapper, 'stat-active-today')).toContain('12')
    expect(text(wrapper, 'stat-new-today')).toContain('New users today')
    expect(text(wrapper, 'stat-new-today')).toContain('3')
    expect(text(wrapper, 'stat-total-locations')).toContain('Total locations')
    expect(text(wrapper, 'stat-total-locations')).toContain('48')
    expect(text(wrapper, 'stat-pending-locations')).toContain('Suggested locations')
    expect(text(wrapper, 'stat-pending-locations')).toContain('7')
  })

  test('big numbers are written with separators', async () => {
    setup()
    summary.totalLocations = 12345
    const wrapper = await open()
    expect(text(wrapper, 'stat-total-locations')).toContain('12,345')
  })

  test('shows no personal details, only the figures', async () => {
    setup()
    const wrapper = await open()
    expect(wrapper.text()).not.toMatch(/@|\buser-\d/)
  })
})

describe('registered users over time (scenario 5)', () => {
  test('is a line chart of the running total, with a title and named axes', async () => {
    setup()
    const wrapper = await open()
    expect(wrapper.get('[data-testid="registered-card"]').text()).toContain('Registered users')
    expect(series(wrapper, 'registered-chart')).toEqual(registered.day)
    expect(wrapper.get('[data-testid="registered-x-label"]').text()).toBe('Date')
    expect(wrapper.get('[data-testid="registered-y-label"]').text()).toBe('Registered users')
    expect(wrapper.get('[data-testid="registered-chart"]').attributes('data-kind')).toBe('line')
  })

  test.each([
    ['Per month', 'month', 12],
    ['Per year', 'year', 2],
    ['Per day', 'day', 30],
  ])('%s asks for %s and plots %i points', async (label, granularity, count) => {
    const get = setup()
    const wrapper = await open()
    await choose(wrapper, 'registered-views', label)
    expect(get).toHaveBeenCalledWith(
      `/v1/admin/analytics/registered-users?granularity=${granularity}`,
    )
    expect(series(wrapper, 'registered-chart')).toHaveLength(count)
  })

  test('has a view for day, month, and year, and nothing else', async () => {
    setup()
    const wrapper = await open()
    expect(wrapper.findAll('[data-testid="registered-views"] button').map((b) => b.text())).toEqual(
      ['Per day', 'Per month', 'Per year'],
    )
  })
})

describe('active users (scenarios 6 and 7)', () => {
  test('is a bar chart with one bar per period, named axes, and a day, month, and year view', async () => {
    setup()
    const wrapper = await open()
    expect(wrapper.get('[data-testid="active-chart"]').attributes('data-kind')).toBe('bar')
    expect(series(wrapper, 'active-chart')).toEqual(active.day)
    expect(wrapper.get('[data-testid="active-y-label"]').text()).toBe('Active users')
    expect(wrapper.findAll('[data-testid="active-views"] button').map((b) => b.text())).toEqual([
      'Per day',
      'Per month',
      'Per year',
    ])
  })

  test.each([
    ['Per month', 'month', 12],
    ['Per year', 'year', 2],
  ])('%s shows %i bars from the %s series', async (label, granularity, count) => {
    const get = setup()
    const wrapper = await open()
    await choose(wrapper, 'active-views', label)
    expect(get).toHaveBeenCalledWith(`/v1/admin/analytics/active-users?granularity=${granularity}`)
    expect(series(wrapper, 'active-chart')).toHaveLength(count)
  })

  test('a period with nobody active is a bar of height zero, not a gap', async () => {
    setup()
    const wrapper = await open()
    const points = series(wrapper, 'active-chart')
    expect(points).toHaveLength(30)
    expect(points.filter((p) => p.value === 0).length).toBeGreaterThan(0)
    expect(points.every((p) => Number.isInteger(p.value) && p.value >= 0)).toBe(true)
    expect(wrapper.find('[data-testid="active-empty"]').exists()).toBe(false)
  })

  test('the two charts change views independently', async () => {
    setup()
    const wrapper = await open()
    await choose(wrapper, 'active-views', 'Per year')
    expect(series(wrapper, 'active-chart')).toHaveLength(2)
    expect(series(wrapper, 'registered-chart')).toHaveLength(30)
  })

  test('the chosen view is marked', async () => {
    setup()
    const wrapper = await open()
    await choose(wrapper, 'active-views', 'Per month')
    const pressed = wrapper
      .findAll('[data-testid="active-views"] button')
      .map((b) => [b.text(), b.attributes('aria-pressed')])
    expect(pressed).toEqual([
      ['Per day', 'false'],
      ['Per month', 'true'],
      ['Per year', 'false'],
    ])
  })
})

describe('nothing yet (scenario 9)', () => {
  beforeEach(() => {
    summary = {
      ...summary,
      activeUsersToday: 0,
      newUsersToday: 0,
      totalLocations: 0,
      pendingLocations: 0,
    }
    registered = {
      day: days(30, () => 0),
      month: days(12, () => 0),
      year: [{ period: '2026', value: 0 }],
    }
    active = {
      day: days(30, () => 0),
      month: days(12, () => 0),
      year: [{ period: '2026', value: 0 }],
    }
  })

  test('every count is zero', async () => {
    setup()
    const wrapper = await open()
    for (const id of ['active-today', 'new-today', 'total-locations', 'pending-locations'])
      expect(wrapper.get(`[data-testid="stat-${id}"] [data-testid="stat-value"]`).text()).toBe('0')
  })

  test('the charts say there is nothing yet, and nothing is shown as an error', async () => {
    setup()
    const wrapper = await open()
    expect(wrapper.get('[data-testid="registered-empty"]').text()).toMatch(/no users yet/i)
    expect(wrapper.get('[data-testid="active-empty"]').text()).toMatch(/no activity yet/i)
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
  })

  test('the views still work, so the admin can look at another range', async () => {
    setup()
    const wrapper = await open()
    await choose(wrapper, 'active-views', 'Per month')
    expect(wrapper.find('[data-testid="active-empty"]').exists()).toBe(true)
  })
})

describe('loading and failing', () => {
  test('shows the cards while the figures arrive, with no zeros that are not real', async () => {
    const get = setup()
    let release: (v: unknown) => void = () => {}
    get.mockImplementation(
      () => new Promise((resolve) => (release = resolve as (v: unknown) => void)),
    )
    const wrapper = mount(AdminDashboard, { attachTo: document.body })
    mounted.push(wrapper)
    await flushPromises()
    expect(wrapper.get('[data-testid="stat-active-today"]').attributes('aria-busy')).toBe('true')
    expect(text(wrapper, 'stat-active-today')).not.toMatch(/\b0\b/)
    release(summary)
  })

  test('offline keeps the page and offers Try again', async () => {
    setup()
    failing = true
    const wrapper = await open()
    expect(wrapper.get('[role="alert"]').text()).toMatch(/can't load|offline/i)
    failing = false
    await wrapper.get('[data-testid="analytics-retry"]').trigger('click')
    await flushPromises()
    expect(text(wrapper, 'stat-active-today')).toContain('12')
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
  })

  test('keeps the old figures on screen when a refresh fails', async () => {
    const get = setup()
    const wrapper = await open()
    failing = true
    notifyListChanged()
    await flushPromises()
    expect(get.mock.calls.length).toBeGreaterThan(3)
    expect(text(wrapper, 'stat-total-locations')).toContain('48')
  })
})

describe('staying current (scenario 8; FR-068)', () => {
  test('asks for the figures again every 30 seconds', async () => {
    const get = setup()
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    const wrapper = await open()
    const summaries = () =>
      get.mock.calls.filter(([p]) => p === '/v1/admin/analytics/summary').length
    expect(summaries()).toBe(1)
    await vi.advanceTimersByTimeAsync(29_000)
    expect(summaries()).toBe(1)
    await vi.advanceTimersByTimeAsync(2_000)
    expect(summaries()).toBe(2)
    summary = { ...summary, pendingLocations: 8 }
    await vi.advanceTimersByTimeAsync(30_000)
    await flushPromises()
    expect(text(wrapper, 'stat-pending-locations')).toContain('8')
  })

  test('a new or decided suggestion refreshes the counts at once', async () => {
    const get = setup()
    const wrapper = await open()
    summary = { ...summary, pendingLocations: 8, totalLocations: 49 }
    notifyListChanged()
    await vi.waitFor(() => expect(text(wrapper, 'stat-pending-locations')).toContain('8'))
    expect(text(wrapper, 'stat-total-locations')).toContain('49')
    expect(get.mock.calls.length).toBeGreaterThan(3)
  })

  test('stops asking when the Dashboard is closed', async () => {
    const get = setup()
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    const wrapper = await open()
    wrapper.unmount()
    mounted.pop()
    const before = get.mock.calls.length
    await vi.advanceTimersByTimeAsync(120_000)
    expect(get.mock.calls.length).toBe(before)
  })
})

describe('who gets the analytics (scenarios 1 and 11)', () => {
  const stub = (id: string) =>
    defineComponent({ setup: () => () => h('div', { 'data-testid': id }) })
  const stubs = { TrackerDashboard: stub('tracker'), AdminDashboard: stub('analytics') }
  const as = (role: 'admin' | 'user' | null) => {
    const session = useSessionStore()
    session.user = role ? { id: 'x', name: 'X', email: 'x@poopal.test', role } : null
    return mount(DashboardView, { global: { stubs } })
  }

  test('an admin gets the analytics and none of the personal tracker', () => {
    const wrapper = as('admin')
    expect(wrapper.find('[data-testid="analytics"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="tracker"]').exists()).toBe(false)
  })

  test.each([['user' as const], [null]])('%s gets the tracker and never the analytics', (role) => {
    const wrapper = as(role)
    expect(wrapper.find('[data-testid="tracker"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="analytics"]').exists()).toBe(false)
  })

  test('the analytics show none of the tracker views', async () => {
    setup()
    const wrapper = await open()
    for (const gone of ['count', 'history-row', 'calendar-heading', 'chart', 'chart-views'])
      expect(wrapper.find(`[data-testid="${gone}"]`).exists(), gone).toBe(false)
  })

  test('signing out of an admin account puts the tracker back', async () => {
    const wrapper = as('admin')
    useSessionStore().user = null
    await flushPromises()
    expect(wrapper.find('[data-testid="tracker"]').exists()).toBe(true)
  })
})
