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

test('each period changes the count, and the history keeps the latest entries (FR-008, FR-009)', async ({
  page,
}) => {
  await open(page, ENTRIES)
  const expected: [string, number][] = [
    ['Today', 2],
    ['Week', 3],
    ['Month', 5],
    ['Year', 7],
  ]
  for (const [label, n] of expected) {
    await page.getByRole('button', { name: label, exact: true }).click()
    await expect(count(page)).toHaveText(String(n))
    await expect(rows(page)).toHaveCount(ENTRIES.length)
  }
})

test('Range opens a floating range calendar that applies the range and closes (FR-008a, FR-008b)', async ({
  page,
}) => {
  await open(page, ENTRIES)
  const range = page.getByRole('button', { name: 'Range', exact: true })
  await range.click()
  const calendar = page.locator('[data-slot="range-calendar"]')
  await expect(calendar).toBeVisible()
  // It floats below the bar, over the content, not inside the card.
  const card = page.getByTestId('summary-card')
  expect(await card.locator('[data-slot="range-calendar"]').count()).toBe(0)
  const bar = (await page.getByRole('group', { name: 'Period' }).boundingBox())!
  const box = (await calendar.boundingBox())!
  expect(box.y).toBeGreaterThanOrEqual(bar.y + bar.height - 1)
  // The library positions the popover through a wrapper around it, which floats over the page.
  expect(
    await calendar.evaluate(
      (el) => getComputedStyle(el.closest('[data-reka-popper-content-wrapper]')!).position,
    ),
  ).toMatch(/fixed|absolute/)
  const day = (n: number) =>
    calendar.locator('[data-slot="range-calendar-trigger"]:not([data-outside-view])', {
      hasText: new RegExp(`^${n}$`),
    })
  // Tapped in reverse order, the calendar still makes 1 to 12 December, then closes.
  await day(12).click()
  await day(1).click()
  await expect(calendar).toHaveCount(0)
  await expect(count(page)).toHaveText('2')
  await expect(card).toContainText(/Dec 1/)

  // Reopening shows the chosen range; Escape closes it and keeps the range.
  await range.click()
  await expect(calendar.locator('[data-selection-start]')).toHaveText('1')
  await page.keyboard.press('Escape')
  await expect(calendar).toHaveCount(0)
  await expect(count(page)).toHaveText('2')
})

test('the range calendar and the jump to menu animate in and out (FR-008b)', async ({ page }) => {
  await open(page, ENTRIES)
  await page.getByRole('button', { name: 'Range', exact: true }).click()
  const popover = page.getByTestId('range-popover')
  await expect(popover).toBeVisible()
  const opening = await popover.evaluate((el) => getComputedStyle(el).animationName)
  expect(opening).not.toBe('none')
  const duration = await popover.evaluate((el) =>
    parseFloat(getComputedStyle(el).animationDuration),
  )
  expect(duration * 1000).toBeGreaterThanOrEqual(150)
  expect(duration * 1000).toBeLessThanOrEqual(300)
  await page.keyboard.press('Escape')
  // On the way out it stays briefly with a closing animation.
  const closing = await popover.evaluate((el) => [
    el.getAttribute('data-state'),
    getComputedStyle(el).animationName,
  ])
  expect(closing[0]).toBe('closed')
  expect(closing[1]).not.toBe('none')
  await expect(popover).toHaveCount(0)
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
  await page.getByRole('button', { name: 'Month', exact: true }).click()
  await expect(count(page)).toHaveText('5')
  await rows(page).first().getByRole('button', { name: 'Delete entry' }).click()
  await expect(count(page)).toHaveText('4')
  // The history is not filtered by the period (FR-009), so it keeps every other entry.
  await expect(rows(page)).toHaveCount(ENTRIES.length - 1)
})

test('an empty history points to Log new entry, centered in a box as tall as 5 rows (FR-009a)', async ({
  page,
}) => {
  await open(page, [])
  await expect(count(page)).toHaveText('0')
  const message = page.getByText('No entries yet')
  await expect(message).toContainText('Log new entry')
  await expect(page.getByRole('button', { name: 'Log new entry' })).toBeVisible()
  const box = (await page.getByTestId('history-list').boundingBox())!
  expect(box.height).toBeGreaterThan(296)
  expect(box.height).toBeLessThan(306)
  // The outline mascot and the message sit together in the middle of the box (FR-004d).
  const mascot = page.getByTestId('history-list').getByTestId('empty-mascot')
  await expect(mascot).toBeVisible()
  const art = (await mascot.boundingBox())!
  const text = (await message.boundingBox())!
  expect(art.y + art.height).toBeLessThanOrEqual(text.y + 1)
  const middle = (art.y + text.y + text.height) / 2
  expect(Math.abs(middle - (box.y + box.height / 2))).toBeLessThan(6)
})

test('with fewer than 5 entries the history is still as tall as 5 rows, with the rows at the top (FR-009a)', async ({
  page,
}) => {
  await open(page, ENTRIES.slice(0, 2))
  await expect(rows(page)).toHaveCount(2)
  const box = (await page.getByTestId('history-list').boundingBox())!
  const rowHeight = (await rows(page).first().boundingBox())!.height
  expect(Math.abs(box.height - rowHeight * 5)).toBeLessThan(rowHeight / 2)
  const first = (await rows(page).first().boundingBox())!
  expect(first.y - box.y).toBeLessThan(3)
})

// The history, its 5-row height, View More, and the full history drawer (FR-009 to FR-009d, US1 scenarios 8 to
// 13). Fourteen entries on seven days, newest on 24 December.
const MANY: Seed[] = [24, 24, 23, 22, 22, 21, 20, 19, 18, 17, 10, 10, 3, 1].map((day, i) => ({
  when: manila(
    `2026-12-${String(day).padStart(2, '0')}T${String(8 + (i % 10)).padStart(2, '0')}:00:00`,
  ),
  place: { kind: 'home' as const },
}))

test.describe('the history and the full history drawer', () => {
  test('the history is 5 rows tall and scrolls, holds the 10 latest, and ends with View More', async ({
    page,
  }) => {
    await open(page, MANY)
    const list = page.getByTestId('history-list')
    await expect(rows(page)).toHaveCount(10)
    const rowHeight = (await rows(page).first().boundingBox())!.height
    const box = (await list.boundingBox())!
    expect(Math.abs(box.height - rowHeight * 5)).toBeLessThan(rowHeight / 2)
    expect(await list.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true)
    // Scrolling the list to its end shows View More, and the page itself stays where it was.
    const before = await page.evaluate(() => window.scrollY)
    await list.evaluate((el) => (el.scrollTop = el.scrollHeight))
    const more = page.getByRole('button', { name: 'View More' })
    await expect(more).toBeInViewport()
    expect(await page.evaluate(() => window.scrollY)).toBe(before)
  })

  test('with 10 entries or fewer there is no View More', async ({ page }) => {
    await open(page, MANY.slice(0, 10))
    await expect(rows(page)).toHaveCount(10)
    await expect(page.getByRole('button', { name: 'View More' })).toHaveCount(0)
  })

  test('View More opens a full-screen drawer of every entry, by day, with the day pinned on top', async ({
    page,
  }) => {
    await open(page, MANY)
    await page.getByRole('button', { name: 'View More' }).click()
    const drawer = page.getByTestId('full-history')
    await expect(drawer).toBeVisible()
    expect((await drawer.boundingBox())!.height).toBeGreaterThan(700)
    await expect(drawer.getByTestId('full-history-row')).toHaveCount(MANY.length)
    const labels = drawer.getByTestId('day-label')
    await expect(labels.first()).toHaveText('Today')
    await expect(labels.nth(1)).toHaveText('Yesterday')
    await expect(labels.nth(2)).toHaveText('Tuesday, December 22')
    // Scrolled into an earlier day, its label is pinned at the top of the list.
    const scroller = drawer.getByTestId('full-history-scroll')
    await scroller.evaluate((el) => {
      const label = el.querySelector<HTMLElement>('[data-day="2026-12-10"]')!
      el.scrollTop += label.getBoundingClientRect().top - el.getBoundingClientRect().top + 4
    })
    await expect(drawer.getByTestId('jump-to')).toHaveText(/Thursday, December 10/)
  })

  test('the full history drawer has no X button and closes with Escape or the back button (FR-004c)', async ({
    page,
  }) => {
    await open(page, MANY)
    await page.getByRole('button', { name: 'View More' }).click()
    const drawer = page.getByTestId('full-history')
    await expect(drawer).toBeVisible()
    await expect(drawer.getByRole('button', { name: 'Close' })).toHaveCount(0)
    await page.keyboard.press('Escape')
    await expect(drawer).toHaveCount(0)
    await page.getByRole('button', { name: 'View More' }).click()
    await expect(drawer).toBeVisible()
    await page.goBack()
    await expect(drawer).toHaveCount(0)
  })

  test('the pinned label opens a jump to menu, and its shortcuts and calendar scroll the list', async ({
    page,
  }) => {
    await open(page, MANY)
    await page.getByRole('button', { name: 'View More' }).click()
    const drawer = page.getByTestId('full-history')
    const jump = drawer.getByTestId('jump-to')
    const pinned = () => jump.textContent()

    await jump.click()
    const menu = page.getByTestId('jump-menu')
    await expect(menu.getByText('Jump to', { exact: true })).toBeVisible()
    // It opens with an animation (FR-008b).
    expect(await menu.evaluate((el) => getComputedStyle(el).animationName)).not.toBe('none')
    await expect(menu.getByText('Jump to a date')).toBeVisible()
    // Today is highlighted, and later days cannot be picked.
    await expect(menu.locator('[data-today]')).toHaveText('24')
    await expect(menu.locator('[data-disabled]', { hasText: /^31$/ }).first()).toBeVisible()

    // Last week: 17 December has an entry.
    await menu.getByRole('button', { name: 'Last week' }).click()
    await expect(menu).toHaveCount(0)
    await expect.poll(pinned).toMatch(/Thursday, December 17/)

    // First entry: 1 December, the oldest.
    await jump.click()
    await page.getByTestId('jump-menu').getByRole('button', { name: 'First entry' }).click()
    await expect.poll(pinned).toMatch(/Tuesday, December 1/)

    // A day with no entries lands on the nearest earlier day that has some: 15 December goes to 10.
    await jump.click()
    await page
      .getByTestId('jump-menu')
      .locator('[data-slot="calendar-cell-trigger"]:not([data-outside-view])', { hasText: /^15$/ })
      .click()
    await expect.poll(pinned).toMatch(/Thursday, December 10/)
  })

  test('deleting in the drawer removes the entry from both lists', async ({ page }) => {
    await open(page, MANY)
    await page.getByRole('button', { name: 'View More' }).click()
    const drawer = page.getByTestId('full-history')
    await drawer
      .getByTestId('full-history-row')
      .first()
      .getByRole('button', { name: 'Delete entry' })
      .click()
    await expect(drawer.getByTestId('full-history-row')).toHaveCount(MANY.length - 1)
    await page.keyboard.press('Escape')
    await expect(count(page)).toHaveText('1')
  })
})

// The selected segment's highlight slides to the new one, like the tab bar's (FR-008, T201).
test('the period highlight slides from the old segment to the new one', async ({ page }) => {
  await page.goto('/#/dashboard')
  const bar = page.getByRole('group', { name: 'Period' })
  const highlight = bar.getByTestId('period-highlight')
  await expect(highlight).toHaveCount(1)
  const left = (el: Element) => el.getBoundingClientRect().left
  const today = await bar.getByRole('button', { name: 'Today' }).evaluate(left)
  const year = await bar.getByRole('button', { name: 'Year' }).evaluate(left)
  expect(Math.abs((await highlight.evaluate(left)) - today)).toBeLessThan(2)
  // Sample the highlight's position over the slide: it passes through the segments between.
  const path = await page.evaluate(async () => {
    const btn = [...document.querySelectorAll('[aria-label="Period"] button')].find(
      (b) => b.textContent?.trim() === 'Year',
    ) as HTMLElement
    btn.click()
    const xs: number[] = []
    const start = performance.now()
    while (performance.now() - start < 500) {
      await new Promise(requestAnimationFrame)
      const h = document.querySelector('[data-testid="period-highlight"]')
      if (h) xs.push(Math.round(h.getBoundingClientRect().left))
    }
    return xs
  })
  expect(
    path.some((x) => x > today + 10 && x < year - 10),
    path.join(','),
  ).toBe(true)
  expect(Math.abs((await highlight.evaluate(left)) - year)).toBeLessThan(2)
  await expect(bar.getByRole('button', { name: 'Year' })).toHaveAttribute('aria-pressed', 'true')
})

// The period bar touches the card's top and side edges, with no padding between them (FR-008, T201).
test('the period bar touches the top and side edges of the card', async ({ page }) => {
  await page.goto('/#/dashboard')
  const card = (await page.getByTestId('summary-card').boundingBox())!
  const bar = (await page.getByRole('group', { name: 'Period' }).boundingBox())!
  expect(Math.abs(bar.y - card.y)).toBeLessThanOrEqual(1)
  expect(Math.abs(bar.x - card.x)).toBeLessThanOrEqual(1)
  expect(Math.abs(bar.x + bar.width - (card.x + card.width))).toBeLessThanOrEqual(1)
})
