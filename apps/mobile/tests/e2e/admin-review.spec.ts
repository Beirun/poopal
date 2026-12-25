// Admins review suggestions end to end, with two browser windows (US7 scenarios 1 to 11; SC-007, SC-012, SC-013).
// Needs the services and sample data from `pnpm env:reset`.
import { expect, test, type Browser, type Page } from '@playwright/test'

const API = 'http://localhost:8787'
const PASSWORD = 'poopal-dev-1234'
const ORIGIN = 'http://localhost:1420'
const MAKER = 'user@poopal.test'
const ADMIN_A = 'admin@poopal.test'
const ADMIN_B = 'admin2@poopal.test'
/** Seeded suggestions of `user@`. */
const ONE = { id: '00000000-0000-4000-8000-000000000201', text: 'Binondo Church Side Restroom' }
const TWO = { id: '00000000-0000-4000-8000-000000000202', text: 'Fort Santiago Visitor Restroom' }

test.beforeEach(async ({ request }) => {
  expect((await request.post(`${API}/dev/reset-suggestions`)).ok()).toBe(true)
})

/** A second, separate browser window for another person. */
async function openWindow(browser: Browser, baseURL: string | undefined) {
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 360, height: 740 },
    timezoneId: 'Asia/Manila',
    geolocation: { latitude: 14.5995, longitude: 120.9842 },
    permissions: ['geolocation'],
  })
  return { context, page: await context.newPage() }
}

async function signIn(page: Page, email: string) {
  await page.goto('/#/sign-in')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(/#\/dashboard/)
}

async function openList(page: Page) {
  await page.getByRole('link', { name: 'Map' }).click()
  await page.waitForFunction(() => window.__poopal?.map() != null, undefined, { timeout: 20_000 })
  await page.getByTestId('list-button').click()
  await expect(page.getByTestId('list-row').first()).toBeVisible({ timeout: 10_000 })
}

const row = (page: Page, id: string) => page.locator(`[data-id="${id}"]`)
const status = (page: Page, id: string) => row(page, id).getByTestId('row-status')
const dialog = (page: Page) => page.getByRole('alertdialog')

async function token(email: string) {
  const res = await fetch(`${API}/api/auth/sign-in/email`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: ORIGIN },
    body: JSON.stringify({ email, password: PASSWORD }),
  })
  return res.headers.get('set-auth-token')!
}
const pendingOf = async (email: string) =>
  (
    (await (
      await fetch(`${API}/v1/me`, { headers: { authorization: `Bearer ${await token(email)}` } })
    ).json()) as { suggestions: { pending: number } }
  ).suggestions.pending
const onMap = async (id: string) =>
  (
    (await (await fetch(`${API}/v1/locations?bbox=120.9,14.5,121.1,14.7`)).json()) as {
      items: { id: string }[]
    }
  ).items.some((i) => i.id === id)

test.describe('the rows (scenarios 1 to 3)', () => {
  test('pending ones come first with a check and an X, and decided ones only a label', async ({
    page,
  }) => {
    await signIn(page, ADMIN_A)
    await openList(page)
    const statuses = await page
      .getByTestId('list-row')
      .evaluateAll((rows) => rows.map((r) => r.getAttribute('data-status')))
    const firstDecided = statuses.findIndex((s) => s !== 'pending')
    expect(firstDecided).toBeGreaterThan(0)
    expect(statuses.slice(firstDecided)).not.toContain('pending')
    // Seven pending suggestions are seeded, and each has both buttons.
    await expect(page.getByTestId('approve-button')).toHaveCount(7)
    await expect(page.getByTestId('disapprove-button')).toHaveCount(7)
    const decided = page.locator('[data-testid="list-row"][data-status="approved"]').first()
    await expect(decided.getByTestId('approve-button')).toHaveCount(0)
    await expect(decided.getByTestId('row-status')).toHaveText('Approved')
  })

  test('the buttons fit beside long text without pushing it off the screen', async ({ page }) => {
    await signIn(page, ADMIN_A)
    await openList(page)
    const r = row(page, TWO.id)
    const x = (await r.getByTestId('disapprove-button').boundingBox())!
    const check = (await r.getByTestId('approve-button').boundingBox())!
    expect(x.x + x.width).toBeLessThanOrEqual(360)
    expect(check.x + check.width).toBeLessThanOrEqual(x.x)
    expect(Math.min(x.width, x.height)).toBeGreaterThanOrEqual(36)
    const text = r.getByTestId('row-text')
    expect(await text.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true)
  })

  test('a regular user and a signed-out visitor never see the buttons', async ({
    page,
    browser,
    baseURL,
  }) => {
    await signIn(page, MAKER)
    await openList(page)
    await expect(page.getByTestId('row-status').first()).toBeVisible()
    await expect(page.getByTestId('approve-button')).toHaveCount(0)
    await expect(page.getByTestId('disapprove-button')).toHaveCount(0)

    const out = await openWindow(browser, baseURL)
    await out.page.goto('/#/map')
    await out.page.waitForFunction(() => window.__poopal?.map() != null, undefined, {
      timeout: 20_000,
    })
    await out.page.getByTestId('list-button').click()
    await expect(out.page.getByTestId('list-row').first()).toBeVisible()
    await expect(out.page.getByTestId('approve-button')).toHaveCount(0)
    await out.context.close()
  })
})

test.describe('the dialog (scenarios 4 to 8)', () => {
  test('check names the location, says approved, and shows a bar counting down from 10 seconds', async ({
    page,
  }) => {
    await signIn(page, ADMIN_A)
    await openList(page)
    await row(page, ONE.id).getByTestId('approve-button').click()
    await expect(dialog(page)).toContainText(ONE.text)
    await expect(dialog(page)).toContainText(/will be approved/i)
    await expect(dialog(page).getByRole('button', { name: 'Proceed' })).toBeVisible()
    await expect(dialog(page).getByRole('button', { name: 'Cancel' })).toBeVisible()
    const bar = dialog(page).getByTestId('review-countdown')
    const start = Number(await bar.getAttribute('aria-valuenow'))
    expect(start).toBeGreaterThan(80)
    await page.waitForTimeout(3000)
    const later = Number(await bar.getAttribute('aria-valuenow'))
    expect(later).toBeLessThan(start - 15)
    expect(later).toBeGreaterThan(40)
  })

  test('X says disapproved', async ({ page }) => {
    await signIn(page, ADMIN_A)
    await openList(page)
    await row(page, ONE.id).getByTestId('disapprove-button').click()
    await expect(dialog(page)).toContainText(/will be disapproved/i)
  })

  test('Cancel closes it and the suggestion stays pending (SC-013)', async ({ page }) => {
    await signIn(page, ADMIN_A)
    await openList(page)
    await row(page, ONE.id).getByTestId('approve-button').click()
    await dialog(page).getByRole('button', { name: 'Cancel' }).click()
    await expect(dialog(page)).toHaveCount(0)
    await expect(row(page, ONE.id).getByTestId('approve-button')).toBeVisible()
    expect(await onMap(ONE.id)).toBe(false)
  })

  test('letting the countdown run out closes it and changes nothing (SC-013)', async ({ page }) => {
    test.setTimeout(60_000)
    await signIn(page, ADMIN_A)
    await openList(page)
    await row(page, ONE.id).getByTestId('approve-button').click()
    await expect(dialog(page)).toBeVisible()
    await expect(dialog(page)).toHaveCount(0, { timeout: 13_000 })
    await expect(row(page, ONE.id).getByTestId('approve-button')).toBeVisible()
    expect(await onMap(ONE.id)).toBe(false)
    expect(await pendingOf(MAKER)).toBe(2)
  })
})

test.describe('deciding (scenarios 6, 9, and 10)', () => {
  test('Proceed approves: the row, the map for everyone, and the submitter’s list and count all follow', async ({
    page,
    browser,
    baseURL,
  }) => {
    const maker = await openWindow(browser, baseURL)
    await signIn(maker.page, MAKER)
    await openList(maker.page)
    await expect(status(maker.page, ONE.id)).toHaveText('Pending')
    expect(await pendingOf(MAKER)).toBe(2)

    await signIn(page, ADMIN_A)
    await openList(page)
    await row(page, ONE.id).getByTestId('approve-button').click()
    await dialog(page).getByRole('button', { name: 'Proceed' }).click()
    await expect(dialog(page)).toHaveCount(0)
    await expect(status(page, ONE.id)).toHaveText('Approved')
    await expect(row(page, ONE.id).getByTestId('approve-button')).toHaveCount(0)

    await expect(status(maker.page, ONE.id)).toHaveText('Approved', { timeout: 2000 })
    expect(await onMap(ONE.id)).toBe(true)
    expect(await pendingOf(MAKER)).toBe(1)
    await maker.context.close()
  })

  test('Proceed on an X disapproves: it stays off the map and the submitter sees Disapproved', async ({
    page,
    browser,
    baseURL,
  }) => {
    const maker = await openWindow(browser, baseURL)
    await signIn(maker.page, MAKER)
    await openList(maker.page)
    await signIn(page, ADMIN_A)
    await openList(page)
    await row(page, TWO.id).getByTestId('disapprove-button').click()
    await dialog(page).getByRole('button', { name: 'Proceed' }).click()
    await expect(status(page, TWO.id)).toHaveText('Disapproved')
    await expect(status(maker.page, TWO.id)).toHaveText('Disapproved', { timeout: 2000 })
    expect(await onMap(TWO.id)).toBe(false)
    await maker.context.close()
  })

  test('a decision shows on the map of someone who has it open, without a refresh', async ({
    page,
    browser,
    baseURL,
  }) => {
    const visitor = await openWindow(browser, baseURL)
    await visitor.page.goto('/#/map')
    await visitor.page.waitForFunction(() => window.__poopal?.map() != null, undefined, {
      timeout: 20_000,
    })
    await visitor.page.waitForTimeout(1000)
    // Zoomed in on the place, so it would be drawn as its own icon and not inside a cluster.
    await visitor.page.evaluate(() => window.__poopal!.map()!.moveTo(14.6003, 120.9851, 17))
    await visitor.page.waitForTimeout(1500)
    const placed = () => visitor.page.evaluate((id) => window.__poopal!.map()!.pointOf(id), ONE.id)
    expect(await placed()).toBeNull()

    await signIn(page, ADMIN_A)
    await openList(page)
    await row(page, ONE.id).getByTestId('approve-button').click()
    await dialog(page).getByRole('button', { name: 'Proceed' }).click()
    await expect(status(page, ONE.id)).toHaveText('Approved')
    await expect.poll(placed, { timeout: 4000 }).not.toBeNull()
    await visitor.context.close()
  })
})

test.describe('two admins (scenario 11)', () => {
  test('the second sees the new status at once, and confirming gets "already decided" and changes nothing', async ({
    page,
    browser,
    baseURL,
  }) => {
    const second = await openWindow(browser, baseURL)
    await signIn(page, ADMIN_A)
    await openList(page)
    await signIn(second.page, ADMIN_B)
    await openList(second.page)
    await expect(row(second.page, ONE.id).getByTestId('approve-button')).toBeVisible()

    // The second admin has the dialog open and is about to disapprove.
    await row(second.page, ONE.id).getByTestId('disapprove-button').click()
    await expect(dialog(second.page)).toBeVisible()

    // The first admin approves it.
    await row(page, ONE.id).getByTestId('approve-button').click()
    await dialog(page).getByRole('button', { name: 'Proceed' }).click()
    await expect(status(page, ONE.id)).toHaveText('Approved')

    // The second admin's row follows, and the dialog is still there.
    await expect(status(second.page, ONE.id)).toHaveText('Approved', { timeout: 2000 })
    await expect(dialog(second.page)).toBeVisible()

    await dialog(second.page).getByRole('button', { name: 'Proceed' }).click()
    await expect(second.page.locator('[data-sonner-toast]').first()).toContainText(
      /already decided/i,
    )
    await expect(dialog(second.page)).toHaveCount(0)
    await expect(status(second.page, ONE.id)).toHaveText('Approved')
    expect(await onMap(ONE.id)).toBe(true)
    await second.context.close()
  })

  test('a decision made by someone else shows on the other admin’s row within two seconds', async ({
    page,
    browser,
    baseURL,
  }) => {
    const second = await openWindow(browser, baseURL)
    await signIn(page, ADMIN_A)
    await openList(page)
    await signIn(second.page, ADMIN_B)
    await openList(second.page)
    await row(second.page, TWO.id).getByTestId('disapprove-button').click()
    await dialog(second.page).getByRole('button', { name: 'Proceed' }).click()
    await expect(status(page, TWO.id)).toHaveText('Disapproved', { timeout: 2000 })
    await expect(row(page, TWO.id).getByTestId('approve-button')).toHaveCount(0)
    await second.context.close()
  })
})

test.describe('time to decide (SC-012)', () => {
  test('from opening the list to a confirmed decision takes well under 30 seconds', async ({
    page,
  }) => {
    await signIn(page, ADMIN_A)
    const started = Date.now()
    await openList(page)
    await row(page, TWO.id).getByTestId('approve-button').click()
    await dialog(page).getByRole('button', { name: 'Proceed' }).click()
    await expect(status(page, TWO.id)).toHaveText('Approved')
    expect(Date.now() - started).toBeLessThan(30_000)
  })
})
