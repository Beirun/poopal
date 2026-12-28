// The calendar, the chart, and the history agree for the same entries (US3 scenarios 1 to 7, SC-010).
// The browser's time zone is Asia/Manila (see playwright.config.ts), and today is 24 December 2026.
import { expect, test, type Page } from '@playwright/test'

const NOW = '2026-12-24T07:30:00.000Z'
const manila = (isoLocal: string) => `${isoLocal}+08:00`

type Seed = { when: string; place: { kind: 'home' | 'unpinned' } }
const home = (isoLocal: string): Seed => ({ when: manila(isoLocal), place: { kind: 'home' } })

const ENTRIES: Seed[] = [
  home('2026-12-24T08:00:00'),
  home('2026-12-24T13:00:00'),
  home('2026-12-23T09:00:00'),
  home('2026-12-23T12:00:00'),
  home('2026-12-23T18:00:00'),
  home('2026-12-22T09:00:00'),
  home('2026-12-12T09:00:00'),
  home('2026-11-30T09:00:00'),
  home('2026-11-29T09:00:00'),
  home('2026-03-03T09:00:00'),
]

async function open(page: Page, entries: Seed[]) {
  await page.clock.setFixedTime(new Date(NOW))
  await page.goto('/#/dashboard')
  await page.waitForFunction(() => window.__poopal !== undefined)
  await page.evaluate(async (list) => {
    await window.__poopal!.clear()
    await window.__poopal!.seed(list)
  }, entries)
  await page.reload()
}

const day = (page: Page, date: string) => page.getByTestId(`day-${date}`)
const chart = (page: Page) => page.getByTestId('chart')
const points = async (page: Page) =>
  JSON.parse((await chart(page).getAttribute('data-series'))!) as { day: string; count: number }[]

test.describe('the calendar', () => {
  test('marks days with entries, with a badge when there are several', async ({ page }) => {
    await open(page, ENTRIES)
    await expect(page.getByTestId('calendar-heading')).toContainText('December 2026')
    await expect(day(page, '2026-12-22').getByTestId('poop-icon')).toBeVisible()
    await expect(day(page, '2026-12-22').getByTestId('day-badge')).toHaveCount(0)
    await expect(day(page, '2026-12-23').getByTestId('day-badge')).toHaveText('3')
    await expect(day(page, '2026-12-24').getByTestId('day-badge')).toHaveText('2')
    await expect(day(page, '2026-12-25').getByTestId('poop-icon')).toHaveCount(0)
  })

  test('moving back a month shows that month, and forward brings back December', async ({
    page,
  }) => {
    await open(page, ENTRIES)
    await page.getByTestId('calendar-prev').click()
    await expect(page.getByTestId('calendar-heading')).toContainText('November 2026')
    await expect(day(page, '2026-11-29').getByTestId('poop-icon')).toBeVisible()
    await expect(day(page, '2026-11-30').getByTestId('poop-icon')).toBeVisible()
    await page.getByTestId('calendar-next').click()
    await expect(day(page, '2026-12-23').getByTestId('day-badge')).toHaveText('3')
  })

  test('is not limited by the Dashboard period', async ({ page }) => {
    await open(page, ENTRIES)
    await page.getByRole('button', { name: 'Today', exact: true }).click()
    await expect(page.getByTestId('count')).toHaveText('2')
    await expect(day(page, '2026-12-12').getByTestId('poop-icon')).toBeVisible()
  })
})

test.describe('the chart', () => {
  test('offers Weekly, Monthly, and Yearly, and plots one point per day', async ({ page }) => {
    await open(page, ENTRIES)
    await expect(page.getByTestId('chart-views').getByRole('button')).toHaveText([
      'Weekly',
      'Monthly',
      'Yearly',
    ])
    expect(await points(page)).toHaveLength(7)
    await page.getByRole('button', { name: 'Monthly' }).click()
    await expect.poll(async () => (await points(page)).length).toBe(31)
    await page.getByRole('button', { name: 'Yearly' }).click()
    await expect.poll(async () => (await points(page)).length).toBe(365)
  })

  test('draws a line with the day across and the number of poops up', async ({ page }) => {
    await open(page, ENTRIES)
    await expect(chart(page).locator('svg path').first()).toBeVisible()
    await expect(page.getByTestId('x-axis-label')).toHaveText('Day')
    await expect(page.getByTestId('y-axis-label')).toHaveText('Poops')
  })

  test('a quiet period is a flat line at zero, with no error', async ({ page }) => {
    await open(page, [])
    await expect(page.getByTestId('chart-summary')).toContainText('0 poops')
    expect((await points(page)).every((p) => p.count === 0)).toBe(true)
    await expect(page.getByRole('alert')).toHaveCount(0)
    await page.getByRole('button', { name: 'Yearly' }).click()
    await expect(page.getByTestId('chart-summary')).toContainText('0 poops')
  })
})

// The history no longer follows the period (FR-009), so the card's count is what they agree with (SC-010).
test.describe('the calendar, the chart, and the card agree (SC-010)', () => {
  test('for this month: the same total and the same days', async ({ page }) => {
    await open(page, ENTRIES)
    await page.getByRole('button', { name: 'This month', exact: true }).click()
    const cardCount = Number(await page.getByTestId('count').innerText())

    await page.getByRole('button', { name: 'Monthly' }).click()
    await expect.poll(async () => (await points(page)).length).toBe(31)
    const monthTotal = (await points(page)).reduce((sum, p) => sum + p.count, 0)
    expect(monthTotal).toBe(cardCount)

    let calendarTotal = 0
    for (const p of await points(page)) {
      const cell = day(page, p.day)
      const badge = await cell.getByTestId('day-badge').count()
      const shown = badge
        ? Number(await cell.getByTestId('day-badge').innerText())
        : (await cell.getByTestId('poop-icon').count())
          ? 1
          : 0
      expect(shown, `calendar for ${p.day}`).toBe(p.count)
      calendarTotal += shown
    }
    expect(calendarTotal).toBe(cardCount)
  })

  test('for this year: the yearly chart total equals the history count', async ({ page }) => {
    await open(page, ENTRIES)
    await page.getByRole('button', { name: 'This year', exact: true }).click()
    const cardCount = Number(await page.getByTestId('count').innerText())
    await page.getByRole('button', { name: 'Yearly' }).click()
    await expect.poll(async () => (await points(page)).length).toBe(365)
    expect((await points(page)).reduce((sum, p) => sum + p.count, 0)).toBe(cardCount)
  })

  test('deleting an entry changes all three', async ({ page }) => {
    await open(page, ENTRIES)
    await page.getByRole('button', { name: 'This month', exact: true }).click()
    const before = Number(await page.getByTestId('count').innerText())
    await page
      .getByTestId('history-row')
      .first()
      .getByRole('button', { name: 'Delete entry' })
      .click()
    await expect(page.getByTestId('count')).toHaveText(String(before - 1))
    await page.getByRole('button', { name: 'Monthly' }).click()
    await expect
      .poll(async () => (await points(page)).reduce((sum, p) => sum + p.count, 0))
      .toBe(before - 1)
    await expect(day(page, '2026-12-24').getByTestId('day-badge')).toHaveCount(0)
  })
})
