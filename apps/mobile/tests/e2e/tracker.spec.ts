// The tracker in a real browser: periods, a specific range, empty state, deleting, and persistence
// (US1 scenarios 2 to 6). The browser's time zone is Asia/Manila (see playwright.config.ts).
import { expect, test, type Page } from '@playwright/test'

// Thursday 24 December 2026, 15:30 in Manila.
const NOW = '2026-12-24T07:30:00.000Z'
const manila = (isoLocal: string) => `${isoLocal}+08:00`

type Seed = { when: string; place: { kind: 'home' | 'unpinned' } }
const ENTRIES: Seed[] = [
  { when: manila('2026-12-24T08:00:00'), place: { kind: 'home' } },
  { when: manila('2026-12-24T13:00:00'), place: { kind: 'unpinned' } },
  { when: manila('2026-12-22T09:00:00'), place: { kind: 'home' } },
  { when: manila('2026-12-12T09:00:00'), place: { kind: 'home' } },
  { when: manila('2026-12-01T09:00:00'), place: { kind: 'home' } },
  { when: manila('2026-11-30T09:00:00'), place: { kind: 'home' } },
  { when: manila('2026-03-03T09:00:00'), place: { kind: 'home' } },
  { when: manila('2025-12-31T09:00:00'), place: { kind: 'home' } },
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

const count = (page: Page) => page.getByTestId('count')
const rows = (page: Page) => page.getByTestId('history-row')

test('each period shows its count, and the history lists the same entries', async ({ page }) => {
  await open(page, ENTRIES)
  const expected: [string, number][] = [
    ['Today', 2],
    ['This week', 3],
    ['This month', 5],
    ['This year', 7],
  ]
  for (const [label, n] of expected) {
    await page.getByRole('button', { name: label, exact: true }).click()
    await expect(count(page)).toHaveText(String(n))
    await expect(rows(page)).toHaveCount(n)
  }
})

test('a specific range includes its first and last day', async ({ page }) => {
  await open(page, ENTRIES)
  await page.getByRole('button', { name: 'Specific range' }).click()
  await page.getByLabel('From', { exact: true }).fill('2026-12-01')
  await page.getByLabel('To', { exact: true }).fill('2026-12-12')
  await expect(count(page)).toHaveText('2')
  await page.getByLabel('To', { exact: true }).fill('2026-11-01')
  await expect(page.getByRole('alert')).toContainText('end date is before the start date')
  await expect(count(page)).toHaveText('2')
})

test('entries survive a reload, and the screen keeps working with no network', async ({
  page,
  context,
}) => {
  await open(page, ENTRIES)
  await expect(count(page)).toHaveText('2')
  await page.reload()
  await expect(count(page)).toHaveText('2')

  await context.setOffline(true)
  await page.getByRole('button', { name: 'This month', exact: true }).click()
  await expect(count(page)).toHaveText('5')
  await rows(page).first().getByRole('button', { name: 'Delete entry' }).click()
  await expect(count(page)).toHaveText('4')
  await expect(rows(page)).toHaveCount(4)
})

test('an empty history points to Log new entry', async ({ page }) => {
  await open(page, [])
  await expect(count(page)).toHaveText('0')
  await expect(page.getByText('No entries in this period yet')).toContainText('Log new entry')
  await expect(page.getByRole('button', { name: 'Log new entry' })).toBeVisible()
})
