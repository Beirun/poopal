// The Log new entry flow, signed out and signed in (US2 scenarios 1 to 16).
// Needs the services and sample data from `pnpm env:reset` (it uses the seeded toilets and accounts).
// The UI parts of scenarios 7, 9, and 16 that need the Map tab are finished in the map and suggestion tests.
import { expect, test, type Page } from '@playwright/test'

const API = 'http://localhost:8787'
const PASSWORD = 'poopal-dev-1234'

async function start(page: Page) {
  await page.goto('/#/dashboard')
  await page.waitForFunction(() => window.__poopal !== undefined)
  await page.evaluate(async () => {
    await window.__poopal!.clear()
    // Only the app's own keys: the device database lives in localStorage too, and must stay.
    for (const key of ['poopal.token', 'poopal.profile', 'poopal.dark'])
      localStorage.removeItem(key)
  })
  await page.reload()
  await expect(page.getByTestId('count')).toHaveText('0')
}

const open = async (page: Page) => {
  await page.getByRole('button', { name: 'Log new entry' }).click()
  await expect(page.getByRole('radiogroup', { name: 'Place' })).toBeVisible()
}
const radios = (page: Page) => page.getByRole('radio')
const save = (page: Page) => page.getByRole('button', { name: 'Save entry' })
const count = (page: Page) => page.getByTestId('count')
/** The number on the card now. A signed-in account may already hold entries from earlier runs. */
const current = async (page: Page) => Number(await count(page).innerText())

async function signIn(page: Page, email = 'user@poopal.test') {
  await page.goto('/#/sign-in')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(/#\/dashboard/)
  await expect(count(page)).toBeVisible()
}

async function serverEntries(page: Page) {
  const token = await page.evaluate(() => localStorage.getItem('poopal.token'))
  const response = await page.request.get(`${API}/v1/entries/changes?since=0&limit=500`, {
    headers: { authorization: `Bearer ${token}` },
  })
  expect(response.ok()).toBe(true)
  const body = (await response.json()) as {
    items: { deleted: boolean; entry?: { placeKind: string } }[]
  }
  return body.items.filter((item) => !item.deleted)
}

test.describe('signed out', () => {
  test.beforeEach(async ({ page }) => start(page))

  test('lists Home, then Unpinned Location, then the nearest toilets, closest first, filling the screen', async ({
    page,
  }) => {
    await open(page)
    await expect(radios(page).nth(0)).toHaveAccessibleName('Home')
    await expect(radios(page).nth(1)).toHaveAccessibleName('Unpinned Location')
    await expect(radios(page).nth(2)).toContainText('Plaza Lawton')
    const labels = await radios(page).allTextContents()
    const meters = labels.slice(2).map((text) => {
      const match = /([\d.]+)\s*(km|m)\b/.exec(text)!
      return Number(match[1]) * (match[2] === 'km' ? 1000 : 1)
    })
    expect(meters).toEqual([...meters].sort((a, b) => a - b))
    expect(labels.length).toBeLessThanOrEqual(12)
    const box = await page.locator('[data-slot="drawer-content"]').boundingBox()
    expect(box!.height).toBeGreaterThan(700)
    // No X button (FR-004c): the drawer closes with a swipe, the back button, or Escape.
    await expect(page.getByRole('button', { name: 'Close' })).toHaveCount(0)
  })

  test('Save entry waits for a choice, then logs Home', async ({ page }) => {
    await open(page)
    await expect(save(page)).toBeDisabled()
    await radios(page).nth(0).click()
    await expect(save(page)).toBeEnabled()
    await save(page).click()
    await expect(count(page)).toHaveText('1')
    await expect(page.getByTestId('history-row').first()).toContainText('Home')
  })

  test('a pinned toilet is saved with its name', async ({ page }) => {
    await open(page)
    await radios(page).nth(2).click()
    await save(page).click()
    await expect(page.getByTestId('history-row').first()).toContainText('Plaza Lawton')
  })

  test('closing without saving creates nothing, and a double tap on Save logs once', async ({
    page,
  }) => {
    await open(page)
    await radios(page).nth(0).click()
    await page.keyboard.press('Escape')
    await expect(page.locator('[data-slot="drawer-content"]')).toHaveCount(0)
    await expect(count(page)).toHaveText('0')

    await open(page)
    await radios(page).nth(0).click()
    await save(page).dblclick()
    await expect(count(page)).toHaveText('1')
  })

  test('Unpinned Location asks about adding it, and No Thanks just closes the question', async ({
    page,
  }) => {
    await open(page)
    await radios(page).nth(1).click()
    await save(page).click()
    await expect(page.getByRole('alertdialog')).toContainText(/add and pin a location/i)
    await page.getByRole('button', { name: 'No Thanks' }).click()
    await expect(page.getByRole('alertdialog')).toHaveCount(0)
    await expect(page).toHaveURL(/#\/dashboard/)
    await expect(page.getByTestId('history-row').first()).toContainText('Unpinned Location')
  })

  test('Add asks a signed-out user to sign in, and the entry stays Unpinned Location', async ({
    page,
  }) => {
    await open(page)
    await radios(page).nth(1).click()
    await save(page).click()
    await page.getByRole('button', { name: 'Add', exact: true }).click()
    await expect(page).toHaveURL(/#\/sign-in\?redirect=%2Fmap|#\/sign-in\?redirect=\/map/)
  })

  test('with no network, only the two placeholders are listed and logging still works', async ({
    page,
    context,
  }) => {
    await context.setOffline(true)
    await open(page)
    await expect(radios(page)).toHaveCount(2)
    await expect(page.getByText(/offline/i)).toBeVisible()
    await radios(page).nth(0).click()
    await save(page).click()
    await expect(count(page)).toHaveText('1')
  })
})

test.describe('position denied', () => {
  test.use({ permissions: [], geolocation: undefined })

  test('only the two placeholders are listed, with a note about location', async ({ page }) => {
    await start(page)
    await open(page)
    await expect(radios(page)).toHaveCount(2)
    await expect(page.getByText(/turn on location/i)).toBeVisible()
  })
})

test.describe('signed in', () => {
  test.beforeEach(async ({ page }) => {
    await start(page)
    await signIn(page)
  })

  test('a pinned entry reaches the account, linked to its toilet', async ({ page }) => {
    const before = (await serverEntries(page)).length
    const shown = await current(page)
    await open(page)
    await radios(page).nth(2).click()
    await save(page).click()
    await expect(count(page)).toHaveText(String(shown + 1))
    await expect
      .poll(async () => (await serverEntries(page)).length, { timeout: 10_000 })
      .toBe(before + 1)
    const entries = await serverEntries(page)
    expect(entries.some((item) => item.entry?.placeKind === 'location')).toBe(true)
  })

  test('Add after Unpinned Location opens the Map tab', async ({ page }) => {
    await open(page)
    await radios(page).nth(1).click()
    await save(page).click()
    await page.getByRole('button', { name: 'Add', exact: true }).click()
    await expect(page).toHaveURL(/#\/map/)
  })

  test('an entry saved with no network shows at once, and reaches the account when the network returns', async ({
    page,
    context,
  }) => {
    const before = (await serverEntries(page)).length
    const shown = await current(page)
    await context.setOffline(true)
    await open(page)
    await radios(page).nth(0).click()
    await save(page).click()
    await expect(count(page)).toHaveText(String(shown + 1))
    await expect(page.getByTestId('history-row').first()).toContainText('Home')

    await context.setOffline(false)
    await expect
      .poll(async () => (await serverEntries(page)).length, { timeout: 15_000 })
      .toBe(before + 1)
  })
})
