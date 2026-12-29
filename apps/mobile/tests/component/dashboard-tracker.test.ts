// The tracker Dashboard: card, period, history, delete (US1 scenarios 2, 3, 5, 6, and 7).
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import TrackerDashboard from '../../src/features/dashboard/TrackerDashboard.vue'
import { fixedClock } from '../../src/lib/clock'
import { setClock } from '../../src/lib/clock-instance'
import { setLocalDb } from '../../src/lib/local-db'
import { insertEntry, type Place } from '../../src/lib/local-db/entry-repo'
import { migrate } from '../../src/lib/local-db/migrations'
import { createWasmExecutor } from '../../src/lib/local-db/wasm-executor'

// Thursday 24 December 2026, 15:30 in the machine's time zone.
const NOW = new Date(2026, 11, 24, 15, 30)
const local = (y: number, m: number, d: number, h = 9) => new Date(y, m - 1, d, h)

async function seed(entries: { when: Date; place?: Place }[]) {
  const db = await createWasmExecutor({ storage: 'memory' })
  await migrate(db)
  for (const entry of entries)
    await insertEntry(db, {
      owner: null,
      loggedAt: entry.when,
      place: entry.place ?? { kind: 'home' },
    })
  setLocalDb(db)
}

async function mountDashboard() {
  // Attached to the page, so the floating range calendar can render outside the card.
  const wrapper = mount(TrackerDashboard, { attachTo: document.body })
  await flushPromises()
  await new Promise((resolve) => setTimeout(resolve, 0))
  await flushPromises()
  return wrapper
}

const count = (wrapper: ReturnType<typeof mount>) =>
  Number(wrapper.get('[data-testid="count"]').text())
const rows = (wrapper: ReturnType<typeof mount>) => wrapper.findAll('[data-testid="history-row"]')
const choose = async (wrapper: ReturnType<typeof mount>, label: string) => {
  await wrapper
    .findAll('button')
    .find((b) => b.text() === label)!
    .trigger('click')
  await flushPromises()
  await new Promise((resolve) => setTimeout(resolve, 0))
  await flushPromises()
}

beforeEach(() => {
  setActivePinia(createPinia())
  setClock(fixedClock(NOW))
})
afterEach(() => {
  setLocalDb(null)
  setClock(null)
})

describe('the period bar sits at the top of the card and changes only the count (scenario 2, FR-008)', () => {
  const entries = [
    { when: local(2026, 12, 24, 8) },
    { when: local(2026, 12, 24, 13) },
    { when: local(2026, 12, 22) },
    { when: local(2026, 12, 12) },
    { when: local(2026, 12, 1) },
    { when: local(2026, 11, 30) },
    { when: local(2026, 3, 3) },
    { when: local(2025, 12, 31) },
  ]

  test.each([
    ['Today', 2],
    ['Week', 3],
    ['Month', 5],
    ['Year', 7],
  ])('%s counts %i entries, and the history keeps all the latest ones', async (label, expected) => {
    await seed(entries)
    const wrapper = await mountDashboard()
    await choose(wrapper, label)
    expect(count(wrapper)).toBe(expected)
    expect(rows(wrapper)).toHaveLength(entries.length)
  })

  test('starts on Today', async () => {
    await seed(entries)
    const wrapper = await mountDashboard()
    expect(count(wrapper)).toBe(2)
  })

  test('the period bar is a joined row above the count, and Log new entry comes right after the card (FR-005, FR-007, FR-008)', async () => {
    await seed(entries)
    const wrapper = await mountDashboard()
    const card = wrapper.get('[data-testid="summary-card"]')
    const bar = card.get('[role="group"][aria-label="Period"]')
    expect(bar.findAll('button').map((b) => b.text())).toEqual([
      'Today',
      'Week',
      'Month',
      'Year',
      'Range',
    ])
    // The bar comes before the count inside the card.
    const html = card.html()
    expect(html.indexOf('aria-label="Period"')).toBeLessThan(html.indexOf('data-testid="count"'))
    // The selected segment is marked, and the label above the count names the period in full.
    expect(bar.get('[aria-pressed="true"]').text()).toBe('Today')
    await choose(wrapper, 'Month')
    expect(card.text()).toContain('This month')
    const order = Array.from((wrapper.element as HTMLElement).children)
      .map((el) => el.getAttribute('data-testid') ?? el.tagName.toLowerCase())
      .filter((id) => ['summary-card', 'log-new-entry', 'history'].includes(id))
    expect(order).toEqual(['summary-card', 'log-new-entry', 'history'])
  })
})

/**
 * Taps two days on the floating range calendar, by their day number in the month on show. The calendar floats
 * in a popover outside the card, so the days are found in the page. A real tap moves the pointer onto the day
 * before the click, which the calendar uses to mark the range, so the test does the same.
 */
const rangeDay = (n: number) =>
  Array.from(document.querySelectorAll<HTMLElement>('[data-slot="range-calendar-trigger"]')).find(
    (b) => b.textContent?.trim() === String(n) && !b.hasAttribute('data-outside-view'),
  )!
async function settle() {
  await flushPromises()
  await new Promise((resolve) => setTimeout(resolve, 0))
  await flushPromises()
}
async function tapDay(n: number) {
  rangeDay(n).dispatchEvent(new MouseEvent('mouseenter'))
  rangeDay(n).click()
  await settle()
}
async function pickRange(first: number, second: number) {
  await tapDay(first)
  await tapDay(second)
}

describe('a specific range on a range calendar (scenario 3, FR-008)', () => {
  test('counts the start day and the end day, and nothing outside them', async () => {
    await seed([
      { when: local(2026, 12, 9, 23) },
      { when: local(2026, 12, 10, 0) },
      { when: local(2026, 12, 12, 23) },
      { when: local(2026, 12, 13, 0) },
    ])
    const wrapper = await mountDashboard()
    await choose(wrapper, 'Range')
    // It floats outside the card (FR-008a).
    expect(document.querySelector('[data-slot="range-calendar"]')).not.toBeNull()
    expect(
      wrapper.get('[data-testid="summary-card"]').find('[data-slot="range-calendar"]').exists(),
    ).toBe(false)
    await pickRange(10, 12)
    expect(count(wrapper)).toBe(2)
    expect(rows(wrapper)).toHaveLength(4)
  })

  test('tapping the later day first still makes a valid range', async () => {
    await seed([{ when: local(2026, 12, 11) }, { when: local(2026, 12, 24, 8) }])
    const wrapper = await mountDashboard()
    await choose(wrapper, 'Range')
    await pickRange(12, 10)
    expect(count(wrapper)).toBe(1)
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
  })

  test('only a start day leaves the card as it was', async () => {
    await seed([{ when: local(2026, 12, 24, 8) }, { when: local(2026, 12, 11) }])
    const wrapper = await mountDashboard()
    expect(count(wrapper)).toBe(1)
    await choose(wrapper, 'Range')
    await tapDay(10)
    expect(count(wrapper)).toBe(1)
  })
})

describe('an empty history (scenario 5)', () => {
  test('shows zero and points to the Log new entry button', async () => {
    await seed([])
    const wrapper = await mountDashboard()
    expect(count(wrapper)).toBe(0)
    expect(wrapper.text()).toContain('Log new entry')
    expect(rows(wrapper)).toHaveLength(0)
    // The outline mascot sits above the message (FR-004d).
    expect(wrapper.find('[data-testid="history"] [data-testid="empty-mascot"]').exists()).toBe(true)
  })
})

describe('deleting an entry (scenario 6)', () => {
  test('removes the row and lowers the count by one', async () => {
    await seed([{ when: local(2026, 12, 24, 8) }, { when: local(2026, 12, 24, 13) }])
    const wrapper = await mountDashboard()
    expect(count(wrapper)).toBe(2)
    await rows(wrapper)[0]!.get('button[aria-label="Delete entry"]').trigger('click')
    await flushPromises()
    await new Promise((resolve) => setTimeout(resolve, 0))
    await flushPromises()
    expect(count(wrapper)).toBe(1)
    expect(rows(wrapper)).toHaveLength(1)
  })
})

describe('where each entry happened (scenario 7)', () => {
  test('rows show Home, Unpinned Location, or the toilet’s name', async () => {
    await seed([
      { when: local(2026, 12, 24, 7), place: { kind: 'home' } },
      { when: local(2026, 12, 24, 9), place: { kind: 'unpinned' } },
      {
        when: local(2026, 12, 24, 11),
        place: { kind: 'location', locationId: crypto.randomUUID(), label: 'City Mall, 2F' },
      },
    ])
    const wrapper = await mountDashboard()
    const text = rows(wrapper).map((row) => row.text())
    expect(text[0]).toContain('City Mall, 2F')
    expect(text[1]).toContain('Unpinned Location')
    expect(text[2]).toContain('Home')
  })
})

describe('the calendar and the chart sit under the history and agree with it (US3, SC-010)', () => {
  const entries = [
    { when: local(2026, 12, 24, 8) },
    { when: local(2026, 12, 24, 13) },
    { when: local(2026, 12, 22) },
    { when: local(2026, 12, 12) },
    { when: local(2026, 11, 30) },
  ]

  test('shows the history, then the calendar, then the chart', async () => {
    await seed(entries)
    const wrapper = await mountDashboard()
    const html = wrapper.html()
    const at = (needle: string) => html.indexOf(needle)
    expect(at('history-title')).toBeGreaterThan(-1)
    expect(at('calendar-title')).toBeGreaterThan(at('history-title'))
    expect(at('chart-title')).toBeGreaterThan(at('calendar-title'))
  })

  test('the calendar marks the same days the card counts for the month (SC-010)', async () => {
    await seed(entries)
    const wrapper = await mountDashboard()
    await choose(wrapper, 'Month')
    const marked = wrapper.findAll('[data-testid="poop-icon"]')
    // December 2026 has entries on three days, one of which holds two.
    expect(marked.length).toBe(3)
    expect(count(wrapper)).toBe(4)
    const badges = wrapper.findAll('[data-testid="day-badge"]').map((b) => b.text())
    expect(badges).toEqual(['2'])
  })

  test('the calendar keeps working when the period is Today, because it has its own range', async () => {
    await seed(entries)
    const wrapper = await mountDashboard()
    expect(count(wrapper)).toBe(2)
    expect(wrapper.findAll('[data-testid="poop-icon"]')).toHaveLength(3)
  })

  test('the weekly chart total matches the entries this week, whatever the period is', async () => {
    await seed(entries)
    const wrapper = await mountDashboard()
    await choose(wrapper, 'Year')
    expect(wrapper.get('[data-testid="chart-summary"]').text()).toMatch(/^3 poops/)
  })

  test('deleting an entry updates the history, the calendar, and the chart together', async () => {
    await seed(entries)
    const wrapper = await mountDashboard()
    await rows(wrapper)[0]!.get('button[aria-label="Delete entry"]').trigger('click')
    await flushPromises()
    await new Promise((resolve) => setTimeout(resolve, 0))
    await flushPromises()
    expect(count(wrapper)).toBe(1)
    expect(wrapper.get('[data-testid="chart-summary"]').text()).toMatch(/^2 poops/)
    expect(wrapper.findAll('[data-testid="day-badge"]')).toHaveLength(0)
  })

  test('moving the calendar to November shows that month’s entries', async () => {
    await seed(entries)
    const wrapper = await mountDashboard()
    await wrapper.get('[data-testid="calendar-prev"]').trigger('click')
    await flushPromises()
    await new Promise((resolve) => setTimeout(resolve, 0))
    await flushPromises()
    expect(wrapper.find('[data-testid="day-2026-11-30"] [data-testid="poop-icon"]').exists()).toBe(
      true,
    )
  })
})
