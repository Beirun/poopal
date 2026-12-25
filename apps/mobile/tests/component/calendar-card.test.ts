// The calendar: a poop icon on days with entries, a badge when there are several (US3 scenarios 1 to 4).
import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, test } from 'vitest'
import CalendarCard from '../../src/features/dashboard/CalendarCard.vue'

// Thursday 24 December 2026.
const NOW = new Date(2026, 11, 24, 15, 30)
const at = (y: number, m: number, d: number, h = 12) => ({ loggedAt: new Date(y, m - 1, d, h) })

async function setup(entries: { loggedAt: Date }[]) {
  const wrapper = mount(CalendarCard, { props: { entries, now: NOW }, attachTo: document.body })
  await flushPromises()
  return wrapper
}

/** The cell for a calendar day. The days of the visible month carry their ISO date. */
const cell = (wrapper: ReturnType<typeof mount>, day: string) =>
  wrapper.get(`[data-testid="day-${day}"]`)
const icon = (wrapper: ReturnType<typeof mount>, day: string) =>
  cell(wrapper, day).find('[data-testid="poop-icon"]')
const badge = (wrapper: ReturnType<typeof mount>, day: string) =>
  cell(wrapper, day).find('[data-testid="day-badge"]')

describe('the days with entries', () => {
  const entries = [
    at(2026, 12, 24, 9),
    at(2026, 12, 23, 8),
    at(2026, 12, 23, 9),
    at(2026, 12, 23, 10),
    at(2026, 11, 30),
    at(2026, 11, 29, 8),
    at(2026, 11, 29, 9),
  ]

  test('a day with one entry shows the icon and no badge (scenario 1)', async () => {
    const wrapper = await setup(entries)
    expect(icon(wrapper, '2026-12-24').exists()).toBe(true)
    expect(badge(wrapper, '2026-12-24').exists()).toBe(false)
  })

  test('a day with three entries shows the icon and a badge reading 3 (scenario 2)', async () => {
    const wrapper = await setup(entries)
    expect(icon(wrapper, '2026-12-23').exists()).toBe(true)
    expect(badge(wrapper, '2026-12-23').text()).toBe('3')
  })

  test('a day with no entries shows nothing (scenario 3)', async () => {
    const wrapper = await setup(entries)
    expect(icon(wrapper, '2026-12-25').exists()).toBe(false)
    expect(badge(wrapper, '2026-12-25').exists()).toBe(false)
  })

  test('the icon and count are available to screen readers on the day', async () => {
    const wrapper = await setup(entries)
    expect(cell(wrapper, '2026-12-23').attributes('aria-label')).toMatch(/3 poops/i)
    expect(cell(wrapper, '2026-12-24').attributes('aria-label')).toMatch(/1 poop\b/i)
    expect(cell(wrapper, '2026-12-25').attributes('aria-label') ?? '').not.toMatch(/poop/i)
  })

  test('starts on the month that contains today', async () => {
    const wrapper = await setup(entries)
    expect(wrapper.get('[data-testid="calendar-heading"]').text()).toMatch(/December 2026/)
  })
})

describe('moving between months (scenario 4)', () => {
  const entries = [at(2026, 12, 24), at(2026, 11, 29, 8), at(2026, 11, 29, 9), at(2026, 10, 3)]

  test('the previous month shows its own marks and badges', async () => {
    const wrapper = await setup(entries)
    await wrapper.get('[data-testid="calendar-prev"]').trigger('click')
    await flushPromises()
    expect(wrapper.get('[data-testid="calendar-heading"]').text()).toMatch(/November 2026/)
    expect(badge(wrapper, '2026-11-29').text()).toBe('2')
    expect(wrapper.find('[data-testid="day-2026-12-24"] [data-testid="poop-icon"]').exists()).toBe(
      false,
    )
  })

  test('the next month brings back what was there', async () => {
    const wrapper = await setup(entries)
    await wrapper.get('[data-testid="calendar-prev"]').trigger('click')
    await flushPromises()
    await wrapper.get('[data-testid="calendar-next"]').trigger('click')
    await flushPromises()
    expect(wrapper.get('[data-testid="calendar-heading"]').text()).toMatch(/December 2026/)
    expect(icon(wrapper, '2026-12-24').exists()).toBe(true)
  })

  test('asks for the entries of the month it moved to, because the Dashboard period may not cover it', async () => {
    const wrapper = await setup(entries)
    await wrapper.get('[data-testid="calendar-prev"]').trigger('click')
    await flushPromises()
    const emitted = wrapper.emitted('month') as [{ start: Date; end: Date }][]
    expect(emitted.at(-1)![0]).toEqual({ start: new Date(2026, 10, 1), end: new Date(2026, 11, 1) })
  })
})

describe('an empty calendar', () => {
  test('shows the month with no marks and no error', async () => {
    const wrapper = await setup([])
    expect(wrapper.findAll('[data-testid="poop-icon"]')).toHaveLength(0)
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
  })
})
