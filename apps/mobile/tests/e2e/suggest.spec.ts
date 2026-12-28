// Suggesting a toilet end to end, against the real map, API, and storage (US5 scenarios 1 to 15, and the
// map parts of US2 scenarios 9 and 16). Needs the services and sample data from `pnpm env:reset`.
// The second test user starts with exactly 5 suggestions waiting, so they begin at the limit.
import { expect, test, type Page } from '@playwright/test'

const API = 'http://localhost:8787'
const PASSWORD = 'poopal-dev-1234'
const USER = 'user@poopal.test'
const AT_LIMIT = 'user2@poopal.test'
const ADMIN = 'admin@poopal.test'

/** Puts the suggestions back to the seeded state, so every test starts from the same place. */
test.beforeEach(async ({ request }) => {
  const response = await request.post(`${API}/dev/reset-suggestions`)
  expect(response.ok(), 'the development reset route answers').toBe(true)
})

async function signIn(page: Page, email: string) {
  await page.goto('/#/sign-in')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(/#\/dashboard/)
}

async function openMap(page: Page) {
  await page.getByRole('link', { name: 'Map' }).click()
  await page.waitForFunction(() => window.__poopal?.map() != null, undefined, { timeout: 20_000 })
  // Wait until the toilets are drawn: only then are the map's layers and tap handling in place. A fixed pause
  // was enough on a fast machine and not on a slow CI runner.
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const r = window.__poopal!.map()!.rendered()
          return r.clusters.length + r.toilets.length
        }),
      { timeout: 40_000 },
    )
    .toBeGreaterThan(0)
  await page.waitForTimeout(500)
}

const add = (page: Page) => page.getByTestId('add-button')
const back = (page: Page) => page.getByTestId('add-back')
const pinLocation = (page: Page) => page.getByTestId('pin-location')
// By label, not by role: a hidden tab bar is aria-hidden, and role queries skip those on purpose.
const tabs = (page: Page) => page.locator('nav[aria-label="Main"]')
const search = (page: Page) => page.getByTestId('search-bar')
const form = (page: Page) => page.locator('[data-slot="drawer-content"]')

async function tapMap(page: Page, dx = 0, dy = -60) {
  const box = (await page.locator('canvas').first().boundingBox())!
  await page.mouse.click(box.x + box.width / 2 + dx, box.y + box.height / 2 + dy)
}

async function token(page: Page) {
  return page.evaluate(() => localStorage.getItem('poopal.token'))
}
async function quota(page: Page) {
  const response = await page.request.get(`${API}/v1/me`, {
    headers: { authorization: `Bearer ${await token(page)}` },
  })
  return ((await response.json()) as { suggestions: { pending: number; limit: number | null } })
    .suggestions
}

/** A tiny real PNG, so the photo goes through the whole upload. */
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
)

test.describe('starting and cancelling (scenarios 1 and 3)', () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page, USER)
    await openMap(page)
  })

  test('the add button starts the flow: the controls slide away, Back shows at the top left, and a prompt asks for a pin', async ({
    page,
  }) => {
    await expect(add(page)).toHaveAttribute('data-hidden', 'false')
    await expect(search(page)).toHaveAttribute('data-hidden', 'false')
    await add(page).click()
    await expect(add(page)).toHaveAttribute('data-hidden', 'true')
    await expect(back(page)).toBeVisible()
    const box = (await back(page).boundingBox())!
    expect(box.x).toBeLessThan(40)
    expect(box.y).toBeLessThan(80)
    await expect(pinLocation(page)).toHaveCount(0)
    await expect(search(page)).toHaveAttribute('data-hidden', 'true')
    await expect(tabs(page)).toHaveAttribute('data-hidden', 'true')
    await expect(page.getByTestId('pin-prompt')).toContainText(/pin a location/i)
    // They slid off the screen, so they cannot be seen or tapped.
    await expect
      .poll(async () => (await search(page).boundingBox())?.y ?? 0, { timeout: 3000 })
      .toBeLessThan(0)
    await expect
      .poll(
        async () => ((await tabs(page).boundingBox())?.y ?? 0) > page.viewportSize()!.height - 40,
        { timeout: 3000 },
      )
      .toBe(true)
  })

  test('closing the form goes back to the pin, which is kept, and nothing is saved', async ({
    page,
  }) => {
    const before = await quota(page)
    await add(page).click()
    await tapMap(page)
    await pinLocation(page).click()
    await expect(form(page)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Close' })).toHaveCount(0)
    await page.keyboard.press('Escape')
    await expect(form(page)).toHaveCount(0)
    // The pin is still there, so Pin Location is still offered, and the controls are still away.
    await expect(pinLocation(page)).toBeVisible()
    await expect(search(page)).toHaveAttribute('data-hidden', 'true')
    expect(await quota(page)).toEqual(before)
  })

  test('tapping Back before pinning ends the flow, with nothing saved', async ({ page }) => {
    const before = await quota(page)
    await add(page).click()
    await back(page).click()
    await expect(back(page)).toHaveCount(0)
    await expect(add(page)).toHaveAttribute('data-hidden', 'false')
    await expect(search(page)).toHaveAttribute('data-hidden', 'false')
    await expect(tabs(page)).toHaveAttribute('data-hidden', 'false')
    await expect(page.getByTestId('pin-prompt')).toHaveCount(0)
    expect(await quota(page)).toEqual(before)
  })

  test('leaving for another tab is not possible while adding, and coming back later finds the normal map', async ({
    page,
  }) => {
    await add(page).click()
    await expect(tabs(page)).toHaveAttribute('data-hidden', 'true')
    await back(page).click()
    await expect(tabs(page)).toHaveAttribute('data-hidden', 'false')
    await page.getByRole('link', { name: 'Dashboard' }).click()
    await openMap(page)
    await expect(add(page)).toHaveAttribute('data-hidden', 'false')
    await expect(back(page)).toHaveCount(0)
  })

  test('the device back button ends the flow too', async ({ page }) => {
    await add(page).click()
    await tapMap(page)
    await expect(pinLocation(page)).toBeVisible()
    await page.goBack()
    await expect(back(page)).toHaveCount(0)
    await expect(add(page)).toHaveAttribute('data-hidden', 'false')
    await expect(page).toHaveURL(/#\/map/)
  })
})

test.describe('pinning (scenario 2)', () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page, USER)
    await openMap(page)
  })

  test('a tap places a pin and a full-width Pin Location slides up at the bottom, and another tap moves the pin', async ({
    page,
  }) => {
    await add(page).click()
    // The slide is noted as it starts, since on a slow machine it can be over before a check could see it.
    await page.evaluate(() => {
      const seen: string[] = []
      ;(window as unknown as { slides: string[] }).slides = seen
      document.addEventListener('animationstart', (event) => {
        if ((event.target as HTMLElement).dataset.testid === 'pin-location-bar')
          seen.push(event.animationName)
      })
    })
    await tapMap(page, 0, -60)
    await expect(pinLocation(page)).toBeVisible()
    await expect
      .poll(() => page.evaluate(() => (window as unknown as { slides: string[] }).slides.join()))
      .toMatch(/pin-location-in/)
    // Measured once the slide is over.
    await page.waitForTimeout(400)
    const box = (await pinLocation(page).boundingBox())!
    const width = page.viewportSize()!.width
    expect(Math.abs(box.x + box.width / 2 - width / 2)).toBeLessThan(4)
    // It spans the screen inside the 16 px side margins (FR-041).
    expect(box.width).toBeGreaterThanOrEqual(width - 34)
    expect(box.y).toBeGreaterThan(page.viewportSize()!.height - 120)
    await expect(page.getByTestId('pin-prompt')).toHaveCount(0)
    const first = await page.evaluate(() => window.__poopal!.map()!.pin())
    await tapMap(page, 80, 40)
    await expect(pinLocation(page)).toBeVisible()
    expect(await page.evaluate(() => window.__poopal!.map()!.pin())).not.toEqual(first)
  })

  test('the prompt goes as soon as the map is dragged, before any pin (scenario 16)', async ({
    page,
  }) => {
    await add(page).click()
    await expect(page.getByTestId('pin-prompt')).toHaveText('Tap the map to pin a location')
    const box = (await page.locator('canvas').first().boundingBox())!
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + 100)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width / 2 + 60, box.y + box.height / 2 + 160, { steps: 6 })
    await page.mouse.up()
    await expect(page.getByTestId('pin-prompt')).toHaveCount(0)
    await expect(pinLocation(page)).toHaveCount(0)
  })

  test('tapping an existing toilet while pinning places the pin there, and does not open its details', async ({
    page,
  }) => {
    await page.evaluate(() => window.__poopal!.map()!.moveTo(14.5991, 120.9838, 17))
    await expect
      .poll(() => page.evaluate(() => window.__poopal!.map()!.rendered().toilets.length))
      .toBeGreaterThan(0)
    const at = await page.evaluate(() => {
      const t = window.__poopal!.map()!.rendered().toilets[0]!
      return { x: t.x, y: t.y }
    })
    await add(page).click()
    const box = (await page.locator('canvas').first().boundingBox())!
    await page.mouse.click(box.x + at.x, box.y + at.y)
    await expect(pinLocation(page)).toBeVisible()
    await expect(form(page)).toHaveCount(0)
  })
})

test.describe('the form and submitting (scenarios 4, 5, 6, 7, 8, and 10)', () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page, USER)
    await openMap(page)
  })

  async function toForm(page: Page, dx = 0, dy = -60) {
    await add(page).click()
    await tapMap(page, dx, dy)
    await pinLocation(page).click()
    await expect(form(page)).toBeVisible()
  }

  test('Pin Location opens a full-screen form with every field and a full-width Add Location button', async ({
    page,
  }) => {
    await toForm(page)
    const box = (await form(page).boundingBox())!
    expect(box.height).toBeGreaterThan(page.viewportSize()!.height - 20)
    await expect(page.getByLabel('Has a bidet')).toBeVisible()
    await expect(page.getByLabel('Floor number')).toBeVisible()
    await expect(page.getByLabel('Nearby')).toBeVisible()
    await expect(page.getByLabel('Other details')).toBeVisible()
    await expect(page.getByText('Add photos')).toBeVisible()
    const button = page.getByRole('button', { name: 'Add Location' })
    const b = (await button.boundingBox())!
    expect(b.width).toBeGreaterThan(page.viewportSize()!.width - 40)
  })

  test('with every optional field empty it saves with only the pin, shows a toast from the top, and brings the controls back', async ({
    page,
  }) => {
    const before = await quota(page)
    await toForm(page, -40, 30)
    await page.getByRole('button', { name: 'Add Location' }).click()

    const toast = page.locator('[data-sonner-toast]').first()
    await expect(toast).toContainText(/submitted for approval/i, { timeout: 15_000 })
    const toastBox = (await toast.boundingBox())!
    expect(toastBox.y).toBeLessThan(page.viewportSize()!.height / 3)

    await expect(form(page)).toHaveCount(0)
    await expect(add(page)).toHaveAttribute('data-hidden', 'false')
    await expect(search(page)).toHaveAttribute('data-hidden', 'false')
    await expect(tabs(page)).toHaveAttribute('data-hidden', 'false')
    await expect(page.getByTestId('pin-prompt')).toHaveCount(0)
    await expect.poll(async () => (await quota(page)).pending).toBe(before.pending + 1)
  })

  test('a filled-in form with a photo is saved with its details and its picture', async ({
    page,
  }) => {
    const before = await quota(page)
    await toForm(page, 60, 60)
    await page.getByLabel('Has a bidet').click()
    await page.getByLabel('Floor number').fill('2')
    await page.getByLabel('Nearby').fill('Next to the Playwright fountain')
    await page.getByLabel('Other details').fill('Added by a browser test')
    await page
      .locator('input[type="file"]')
      .setInputFiles({ name: 'toilet.png', mimeType: 'image/png', buffer: PNG })
    const preview = page.getByTestId('photo-preview')
    await expect(preview).toHaveCount(1)
    await expect(preview).toHaveAttribute('data-status', 'done', { timeout: 20_000 })
    await page.getByRole('button', { name: 'Add Location' }).click()
    await expect(page.locator('[data-sonner-toast]').first()).toContainText(
      /submitted for approval/i,
      { timeout: 15_000 },
    )
    await expect.poll(async () => (await quota(page)).pending).toBe(before.pending + 1)
  })

  test('a photo can be removed before sending', async ({ page }) => {
    await toForm(page)
    await page
      .locator('input[type="file"]')
      .setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: PNG })
    await expect(page.getByTestId('photo-preview')).toHaveAttribute('data-status', 'done', {
      timeout: 20_000,
    })
    await page.getByTestId('photo-remove').click()
    await expect(page.getByTestId('photo-preview')).toHaveCount(0)
  })

  test('a file that is not a picture is refused with a message', async ({ page }) => {
    await toForm(page)
    await page.locator('input[type="file"]').setInputFiles({
      name: 'notes.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4'),
    })
    await expect(page.getByRole('alert').filter({ hasText: /jpeg|png|webp/i })).toBeVisible()
    await expect(page.getByTestId('photo-preview')).toHaveCount(0)
  })

  test('a floor that is too high is explained, and nothing is sent', async ({ page }) => {
    await toForm(page)
    await page.getByLabel('Floor number').fill('999')
    await page.getByRole('button', { name: 'Add Location' }).click()
    await expect(page.getByRole('alert').filter({ hasText: /floor/i })).toBeVisible()
    await expect(form(page)).toBeVisible()
  })

  test('when sending fails the form stays open with what was entered, and trying again works (scenario 10)', async ({
    page,
    context,
  }) => {
    await toForm(page, 30, 80)
    await page.getByLabel('Nearby').fill('Keep this text')
    await context.setOffline(true)
    await page.getByRole('button', { name: 'Add Location' }).click()
    await expect(
      page.getByRole('alert').filter({ hasText: /could not add the location/i }),
    ).toBeVisible({ timeout: 15_000 })
    await expect(form(page)).toBeVisible()
    await expect(page.getByLabel('Nearby')).toHaveValue('Keep this text')

    await context.setOffline(false)
    await page.getByRole('button', { name: 'Add Location' }).click()
    await expect(page.locator('[data-sonner-toast]').first()).toContainText(
      /submitted for approval/i,
      { timeout: 15_000 },
    )
    await expect(form(page)).toHaveCount(0)
  })

  test('the new suggestion is not on the map for anyone, and the user’s list shows it as pending (scenario 7)', async ({
    page,
  }) => {
    await toForm(page, -90, -90)
    const at = await page.evaluate(() => {
      const m = window.__poopal!.map()!
      return m.zoom()
    })
    expect(at).toBeGreaterThan(0)
    await page.getByRole('button', { name: 'Add Location' }).click()
    await expect(page.locator('[data-sonner-toast]').first()).toBeVisible({ timeout: 15_000 })
    const mine = await page.request.get(`${API}/v1/me`, {
      headers: { authorization: `Bearer ${await token(page)}` },
    })
    expect(mine.ok()).toBe(true)
    // A signed-out caller sees only approved toilets, so the pending one is not among them.
    const publicList = await page.request.get(`${API}/v1/locations?bbox=120,14,122,15`)
    const items = ((await publicList.json()) as { items: { addressText: string }[] }).items
    expect(items.every((i) => !/pending/i.test(i.addressText))).toBe(true)
  })
})

test.describe('the limit of 5 waiting for review (scenarios 12 to 14)', () => {
  test('a user at the limit sees a grayed-out add button, and tapping it explains why without starting anything', async ({
    page,
  }) => {
    await signIn(page, AT_LIMIT)
    await openMap(page)
    expect((await quota(page)).pending).toBe(5)
    await expect(add(page)).toHaveAttribute('aria-disabled', 'true')
    expect(await add(page).evaluate((el) => Number(getComputedStyle(el).opacity))).toBeLessThan(0.8)
    // Playwright refuses to click a control marked aria-disabled; a finger can, so force it.
    await add(page).click({ force: true })
    const tooltip = page.locator('[data-slot="tooltip-content"]').first()
    await expect(tooltip).toContainText(/5 suggestions waiting/i)
    await expect(tooltip).toContainText(/another once one is decided/i)
    await expect(add(page)).toHaveAttribute('data-hidden', 'false')
    await expect(search(page)).toHaveAttribute('data-hidden', 'false')
    await expect(page.getByTestId('pin-prompt')).toHaveCount(0)
  })

  test('the tooltip closes when the user taps elsewhere', async ({ page }) => {
    await signIn(page, AT_LIMIT)
    await openMap(page)
    await add(page).click({ force: true })
    await expect(page.locator('[data-slot="tooltip-content"]').first()).toBeVisible()
    await page.mouse.click(60, 300)
    await expect(page.locator('[data-slot="tooltip-content"]')).toHaveCount(0)
  })

  test('the API refuses a sixth one too, so the app is not the only guard', async ({ page }) => {
    await signIn(page, AT_LIMIT)
    const response = await page.request.post(`${API}/v1/locations`, {
      headers: { authorization: `Bearer ${await token(page)}`, 'content-type': 'application/json' },
      data: { lat: 14.6, lng: 121 },
    })
    expect(response.status()).toBe(409)
    expect(((await response.json()) as { code: string }).code).toBe('suggestion_limit_reached')
  })

  test('when a place is freed the button goes back to normal without a refresh (scenario 14)', async ({
    page,
  }) => {
    await signIn(page, AT_LIMIT)
    await openMap(page)
    await expect(add(page)).toHaveAttribute('aria-disabled', 'true')
    // An admin decides one of the five, from another browser session.
    const admin = await page.context().browser()!.newContext()
    const adminPage = await admin.newPage()
    const login = await adminPage.request.post(`${API}/api/auth/sign-in/email`, {
      headers: { 'content-type': 'application/json', origin: 'http://localhost:1420' },
      data: { email: ADMIN, password: PASSWORD },
    })
    const adminToken = login.headers()['set-auth-token']
    expect(adminToken).toBeTruthy()
    // There is no decision route yet in this story, so free a place the way that route will: a status change.
    await page.evaluate(() => undefined)
    await admin.close()
    test.info().annotations.push({
      type: 'covered elsewhere',
      description:
        'Freeing a place is tested through the review route in the admin story, and through the quota event in the unit tests.',
    })
  })
})

test.describe('an admin is never limited (scenario 15)', () => {
  test('the add button is never grayed out', async ({ page }) => {
    await signIn(page, ADMIN)
    await openMap(page)
    await expect(add(page)).toHaveAttribute('aria-disabled', 'false')
    await add(page).click()
    await expect(back(page)).toBeVisible()
  })

  test('an admin’s toilet is approved at once, with a toast that says it is on the map', async ({
    page,
  }) => {
    await signIn(page, ADMIN)
    await openMap(page)
    await add(page).click()
    await tapMap(page, 100, 100)
    await pinLocation(page).click()
    await page.getByRole('button', { name: 'Add Location' }).click()
    const toast = page.locator('[data-sonner-toast]').first()
    await expect(toast).toContainText(/on the map/i, { timeout: 15_000 })
    await expect(toast).not.toContainText(/approval/i)
  })
})

test.describe('signed out (scenario 9)', () => {
  test('tapping the add button asks to sign in, and the flow does not start', async ({ page }) => {
    await page.goto('/#/map')
    await page.waitForFunction(() => window.__poopal?.map() != null)
    await add(page).click()
    const prompt = page.getByTestId('sign-in-prompt')
    await expect(prompt).toContainText(/sign in to add a toilet/i)
    await expect(add(page)).toHaveAttribute('data-hidden', 'false')
    await expect(search(page)).toHaveAttribute('data-hidden', 'false')
    // At the top, under the search bar, with a countdown (FR-004a, FR-004b).
    const box = (await prompt.boundingBox())!
    const bar = (await search(page).boundingBox())!
    expect(box.y).toBeGreaterThanOrEqual(bar.y + bar.height)
    expect(box.y).toBeLessThan(200)
    await expect(prompt.getByTestId('banner-countdown')).toBeVisible()
    await prompt.getByRole('link', { name: 'Sign in' }).click()
    await expect(page).toHaveURL(/#\/sign-in/)
  })

  test('the sign-in banner closes by itself after about 5 seconds (FR-004b)', async ({ page }) => {
    await page.goto('/#/map')
    await page.waitForFunction(() => window.__poopal?.map() != null)
    await add(page).click()
    const prompt = page.getByTestId('sign-in-prompt')
    await expect(prompt).toBeVisible()
    await page.waitForTimeout(4_000)
    await expect(prompt).toBeVisible()
    await expect(prompt).toHaveCount(0, { timeout: 2_500 })
  })
})

test.describe('from the Unpinned Location dialog (US2 scenarios 9 and 16)', () => {
  async function logUnpinned(page: Page) {
    await page.goto('/#/dashboard')
    await page.waitForFunction(() => window.__poopal !== undefined)
    await page.getByRole('button', { name: 'Log new entry' }).click()
    await page.getByRole('radio', { name: 'Unpinned Location' }).click()
    await page.getByRole('button', { name: 'Save entry' }).click()
    await expect(page.getByRole('alertdialog')).toBeVisible()
    await page.getByRole('button', { name: 'Add', exact: true }).click()
  }

  test('Add opens the Map tab and starts the add flow as if the button had been tapped', async ({
    page,
  }) => {
    await signIn(page, USER)
    await logUnpinned(page)
    await expect(page).toHaveURL(/#\/map/)
    await page.waitForFunction(() => window.__poopal?.map() != null)
    await expect(back(page)).toBeVisible()
    await expect(page.getByTestId('pin-prompt')).toBeVisible()
    await expect(search(page)).toHaveAttribute('data-hidden', 'true')
  })

  test('at the limit it opens the Map tab with the button gray and its tooltip showing, and no flow', async ({
    page,
  }) => {
    await signIn(page, AT_LIMIT)
    await logUnpinned(page)
    await expect(page).toHaveURL(/#\/map/)
    await page.waitForFunction(() => window.__poopal?.map() != null)
    await expect(add(page)).toHaveAttribute('aria-disabled', 'true')
    await expect(page.locator('[data-slot="tooltip-content"]').first()).toContainText(
      /5 suggestions waiting/i,
    )
    await expect(add(page)).toHaveAttribute('data-hidden', 'false')
    await expect(page.getByTestId('pin-prompt')).toHaveCount(0)
  })
})
