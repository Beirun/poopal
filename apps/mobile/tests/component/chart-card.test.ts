// The line chart: weekly, monthly, yearly; days across, poops up (US3 scenarios 5 to 7).
import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, test } from 'vitest'
import ChartCard from '../../src/features/dashboard/ChartCard.vue'

const NOW = new Date(2026, 11, 24, 15, 30)
const at = (y: number, m: number, d: number, h = 12) => ({ loggedAt: new Date(y, m - 1, d, h) })

async function setup(entries: { loggedAt: Date }[], props: Record<string, unknown> = {}) {
  const wrapper = mount(ChartCard, {
    props: { entries, now: NOW, weekStartsOn: 1, ...props },
    attachTo: document.body,
  })
  await flushPromises()
  return wrapper
}

const button = (wrapper: ReturnType<typeof mount>, label: string) =>
  wrapper.findAll('button').find((b) => b.text() === label)!
const series = (wrapper: ReturnType<typeof mount>) =>
  JSON.parse(wrapper.get('[data-testid="chart"]').attributes('data-series')!) as {
    day: string
    count: number
  }[]

describe('the views (scenario 7)', () => {
  test('offers Weekly, Monthly, and Yearly, and nothing else', async () => {
    const wrapper = await setup([])
    const labels = wrapper.findAll('[data-testid="chart-views"] button').map((b) => b.text())
    expect(labels).toEqual(['Weekly', 'Monthly', 'Yearly'])
  })

  test('starts on Weekly, with the current choice marked', async () => {
    const wrapper = await setup([])
    expect(button(wrapper, 'Weekly').attributes('aria-pressed')).toBe('true')
    expect(button(wrapper, 'Monthly').attributes('aria-pressed')).toBe('false')
  })
})

describe('one point per day (scenario 5)', () => {
  const entries = [
    at(2026, 12, 24, 8),
    at(2026, 12, 24, 13),
    at(2026, 12, 22),
    at(2026, 12, 12),
    at(2026, 3, 3),
  ]

  test.each([
    ['Weekly', 7],
    ['Monthly', 31],
    ['Yearly', 365],
  ])('%s plots %i points', async (label, points) => {
    const wrapper = await setup(entries)
    await button(wrapper, label).trigger('click')
    await flushPromises()
    expect(series(wrapper)).toHaveLength(points)
  })

  test('the points are the number of poops each day', async () => {
    const wrapper = await setup(entries)
    const week = Object.fromEntries(series(wrapper).map((p) => [p.day, p.count]))
    expect(week['2026-12-24']).toBe(2)
    expect(week['2026-12-22']).toBe(1)
    expect(week['2026-12-23']).toBe(0)
  })

  test('the view changes the chart without the page reloading', async () => {
    const wrapper = await setup(entries)
    await button(wrapper, 'Yearly').trigger('click')
    await flushPromises()
    expect(button(wrapper, 'Yearly').attributes('aria-pressed')).toBe('true')
    expect(series(wrapper).find((p) => p.day === '2026-03-03')?.count).toBe(1)
  })
})

describe('the axes', () => {
  test('days go along the horizontal axis and the number of poops up the vertical axis', async () => {
    const wrapper = await setup([at(2026, 12, 24)])
    expect(wrapper.get('[data-testid="chart"]').attributes('aria-label')).toMatch(/poops per day/i)
    expect(wrapper.get('[data-testid="x-axis-label"]').text()).toMatch(/day/i)
    expect(wrapper.get('[data-testid="y-axis-label"]').text()).toMatch(/poops/i)
  })

  test('gives a text summary for people who cannot see the chart', async () => {
    const wrapper = await setup([at(2026, 12, 24), at(2026, 12, 24, 9)])
    expect(wrapper.get('[data-testid="chart-summary"]').text()).toMatch(/2 poops/i)
  })
})

describe('a period with no entries (scenario 6)', () => {
  test.each(['Weekly', 'Monthly', 'Yearly'])(
    '%s is a flat line at zero, not an error',
    async (label) => {
      const wrapper = await setup([])
      await button(wrapper, label).trigger('click')
      await flushPromises()
      expect(series(wrapper).every((p) => p.count === 0)).toBe(true)
      expect(wrapper.find('[role="alert"]').exists()).toBe(false)
      expect(wrapper.get('[data-testid="chart-summary"]').text()).toMatch(/0 poops/i)
    },
  )
})
