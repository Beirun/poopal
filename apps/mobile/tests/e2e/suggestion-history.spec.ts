// Suggestion History end to end, against the real API and live events (US10; FR-052e to FR-052h).
import { expect, test, type Page } from '@playwright/test'

const API = 'http://localhost:8787'
const PASSWORD = 'poopal-dev-1234'
const USER = 'user@poopal.test'
const ADMIN = 'admin@poopal.test'
/** The two seeded suggestions of `user@`. */
const MINE = { id: '00000000-0000-4000-8000-000000000201', text: 'Binondo Church Side' }
const OTHER_MINE = 'Fort Santiago'

test.beforeEach(async ({ request }) => {
  expect((await request.post(`${API}/dev/reset-suggestions`)).ok()).toBe(true)
})

async function signIn(page: Page, email: string) {
  await page.goto('/#/sign-in')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(/#\/dashboard/)
}

async function openHistory(page: Page) {
  await page.getByRole('link', { name: 'Settings' }).click()
  await page.getByRole('link', { name: 'Suggestion History' }).click()
  await expect(page).toHaveURL(/#\/settings\/suggestions/)
  await expect(page.getByTestId('history-row').first()).toBeVisible({ timeout: 10_000 })
}

async function decide(page: Page, id: string, decision: 'approve' | 'disapprove') {
  const signin = await fetch(`${API}/api/auth/sign-in/email`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'http://localhost:1420' },
    body: JSON.stringify({ email: ADMIN, password: PASSWORD }),
  })
  const res = await page.request.post(`${API}/v1/locations/${id}/decision`, {
    headers: { authorization: `Bearer ${signin.headers.get('set-auth-token')}` },
    data: { decision },
  })
  expect(res.ok()).toBe(true)
}

const row = (page: Page, text: string) => page.getByTestId('history-row').filter({ hasText: text })

test('lists the user’s own suggestions with their status, under a pinned day label (scenarios 1 to 3)', async ({
  page,
}) => {
  await signIn(page, USER)
  await openHistory(page)
  await expect(page.getByTestId('history-row')).toHaveCount(2)
  await expect(row(page, MINE.text).getByTestId('row-status')).toHaveText('Pending')
  await expect(row(page, OTHER_MINE).getByTestId('row-status')).toHaveText('Pending')
  // The pinned label names the day at the top of the list.
  const first = (await page.getByTestId('day-label').first().textContent())!.trim()
  await expect(page.getByTestId('jump-to')).toContainText(first)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
})

test('a decision changes the pill within two seconds, with no refresh (scenario 8)', async ({
  page,
}) => {
  await signIn(page, USER)
  await openHistory(page)
  await decide(page, MINE.id, 'disapprove')
  await expect(row(page, MINE.text).getByTestId('row-status')).toHaveText('Disapproved', {
    timeout: 2000,
  })
})

test('a row opens its details, and View in Map shows the pin, then Back returns to the same details (scenarios 5 to 7)', async ({
  page,
}) => {
  await signIn(page, USER)
  await openHistory(page)
  await row(page, MINE.text).click()
  const details = page.getByTestId('list-details')
  await expect(details).toContainText(MINE.text)
  await expect(details.getByTestId('details-status')).toHaveText('Pending')

  await page.getByTestId('view-in-map').click()
  await expect(page).toHaveURL(/#\/map/)
  await page.waitForFunction(() => window.__poopal?.map() != null, undefined, { timeout: 20_000 })
  await expect(page.getByTestId('view-back')).toBeVisible()
  await expect
    .poll(() => page.evaluate(() => window.__poopal!.map()!.pin()))
    .toEqual({ lat: 14.6003, lng: 120.9851 })

  await page.getByTestId('view-back').click()
  await expect(page).toHaveURL(/#\/settings\/suggestions/)
  await expect(page.getByTestId('list-details')).toContainText(MINE.text)
})

test('the device back button returns from the map to the details too', async ({ page }) => {
  await signIn(page, USER)
  await openHistory(page)
  await row(page, MINE.text).click()
  await page.getByTestId('view-in-map').click()
  await expect(page.getByTestId('view-back')).toBeVisible({ timeout: 20_000 })
  await page.goBack()
  await expect(page).toHaveURL(/#\/settings\/suggestions/)
  await expect(page.getByTestId('list-details')).toContainText(MINE.text)
})

test('a signed-out visitor has no Suggestion History in Settings', async ({ page }) => {
  await page.goto('/#/settings')
  await expect(page.getByTestId('dark-row')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Suggestion History' })).toHaveCount(0)
})

test('an admin has no Suggestion History in Settings', async ({ page }) => {
  await signIn(page, ADMIN)
  await page.getByRole('link', { name: 'Settings' }).click()
  await expect(page.getByRole('link', { name: 'Account settings' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Suggestion History' })).toHaveCount(0)
})
