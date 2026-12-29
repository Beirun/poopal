// The locations list end to end, against the real map, API, and live events (US6 scenarios 1 to 9).
// Needs the services and sample data from `pnpm env:reset`. A status change is made through the real
// decision route, as an admin would.
import { expect, test, type Page } from '@playwright/test'

const API = 'http://localhost:8787'
const PASSWORD = 'poopal-dev-1234'
const USER = 'user@poopal.test'
const ADMIN = 'admin@poopal.test'
/** Seeded suggestions: the first belongs to `user@`, the second to `user2@`. */
const MINE_PENDING = { id: '00000000-0000-4000-8000-000000000201', text: 'Binondo Church Side' }
const THEIRS_PENDING = 'Divisoria Market Restroom A'
const THEIRS_PENDING_ID = '00000000-0000-4000-8000-000000000211'
const LONG_APPROVED = 'Lucky Chinatown Mall, 3rd Floor, Binondo, Manila'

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

async function openMap(page: Page) {
  await page.getByRole('link', { name: 'Map' }).click()
  await page.waitForFunction(() => window.__poopal?.map() != null, undefined, { timeout: 20_000 })
  await page.waitForTimeout(500)
}

async function openList(page: Page) {
  await page.getByTestId('list-button').click()
  await expect(page.getByTestId('list-row').first()).toBeVisible({ timeout: 10_000 })
}

const rows = (page: Page) => page.getByTestId('list-row')
const rowFor = (page: Page, text: string) => rows(page).filter({ hasText: text })
const token = (page: Page) => page.evaluate(() => localStorage.getItem('poopal.token'))

async function adminToken() {
  const res = await fetch(`${API}/api/auth/sign-in/email`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'http://localhost:1420' },
    body: JSON.stringify({ email: ADMIN, password: PASSWORD }),
  })
  return res.headers.get('set-auth-token')!
}

/** An admin decides it, through the real decision route. */
async function decide(page: Page, id: string, status: 'approved' | 'disapproved') {
  const res = await page.request.post(`${API}/v1/locations/${id}/decision`, {
    headers: { authorization: `Bearer ${await adminToken()}` },
    data: { decision: status === 'approved' ? 'approve' : 'disapprove' },
  })
  expect(res.ok()).toBe(true)
}

test.describe('the button and the drawer (scenario 1)', () => {
  test('a round button sits at the bottom right, above the add button, and opens a full-screen list', async ({
    page,
  }) => {
    await page.goto('/#/map')
    await page.waitForFunction(() => window.__poopal?.map() != null, undefined, { timeout: 20_000 })
    const button = page.getByTestId('list-button')
    const b = (await button.boundingBox())!
    const a = (await page.getByTestId('add-button').boundingBox())!
    expect(Math.abs(b.width - b.height)).toBeLessThan(2)
    expect(b.width).toBeGreaterThanOrEqual(40)
    // FR-048 (T192): right above the add button, at the right edge.
    expect(b.y + b.height).toBeLessThanOrEqual(a.y)
    expect(b.x + b.width).toBeGreaterThan(360 - 24)

    await openList(page)
    const drawer = page.locator('[data-slot="drawer-content"]')
    const d = (await drawer.boundingBox())!
    expect(d.height).toBeGreaterThan(740 - 20)
    expect(d.width).toBeGreaterThan(360 - 2)
  })
})

test.describe('who sees what (scenarios 2, 3, and 9)', () => {
  test('a signed-in user sees every approved location and every suggestion waiting for review', async ({
    page,
  }) => {
    await signIn(page, USER)
    await openMap(page)
    await openList(page)
    await expect(rowFor(page, 'Plaza Lawton')).toHaveCount(1)
    await expect(rowFor(page, MINE_PENDING.text)).toContainText('Pending')
    await expect(rowFor(page, 'Fort Santiago')).toContainText('Pending')
    // Someone else's pending suggestion is listed too, so it can be voted on (FR-049).
    await expect(rowFor(page, THEIRS_PENDING)).toContainText('Pending')
    await expect(rows(page)).toHaveCount(8 + 7)
  })

  test('someone else’s suggestion drops out of the list once it is disapproved', async ({
    page,
  }) => {
    await signIn(page, USER)
    await openMap(page)
    await openList(page)
    await expect(rowFor(page, THEIRS_PENDING)).toHaveCount(1)
    await decide(page, THEIRS_PENDING_ID, 'disapproved')
    await expect(rowFor(page, THEIRS_PENDING)).toHaveCount(0, { timeout: 2000 })
  })

  test('each row reads icon, then text, then a status label', async ({ page }) => {
    await signIn(page, USER)
    await openMap(page)
    await openList(page)
    const row = rowFor(page, 'Plaza Lawton')
    const icon = (await row.locator('svg').first().boundingBox())!
    const text = (await row.getByTestId('row-text').boundingBox())!
    const label = (await row.getByTestId('row-status').boundingBox())!
    expect(icon.x).toBeLessThan(text.x)
    expect(text.x + text.width).toBeLessThanOrEqual(label.x + 1)
    await expect(row.getByTestId('row-status')).toHaveText('Approved')
  })

  test('someone who is not signed in reads approved locations and opens their details (scenario 9)', async ({
    page,
  }) => {
    await page.goto('/#/map')
    await page.waitForFunction(() => window.__poopal?.map() != null, undefined, { timeout: 20_000 })
    await openList(page)
    await expect(rows(page)).toHaveCount(8)
    await expect(rowFor(page, MINE_PENDING.text)).toHaveCount(0)
    await expect(page.getByText('Pending')).toHaveCount(0)
    await rowFor(page, 'Plaza Lawton').click()
    await expect(page.getByTestId('list-details')).toContainText('Plaza Lawton')
    await expect(page.getByTestId('list-details')).toContainText('Has a bidet')
  })
})

test.describe('long text (scenario 4)', () => {
  test('is cut off with an ellipsis on one line and never pushes the status out', async ({
    page,
  }) => {
    await page.goto('/#/map')
    await page.waitForFunction(() => window.__poopal?.map() != null, undefined, { timeout: 20_000 })
    await openList(page)
    const row = rowFor(page, 'Lucky Chinatown')
    const text = row.getByTestId('row-text')
    const cut = await text.evaluate((el) => ({
      overflows: el.scrollWidth > el.clientWidth,
      ellipsis: getComputedStyle(el).textOverflow,
      wraps: getComputedStyle(el).whiteSpace,
      height: el.getBoundingClientRect().height,
    }))
    expect(cut.overflows).toBe(true)
    expect(cut.ellipsis).toBe('ellipsis')
    expect(cut.wraps).toBe('nowrap')
    expect(cut.height).toBeLessThan(30)
    const label = (await row.getByTestId('row-status').boundingBox())!
    expect(label.x + label.width).toBeLessThanOrEqual(360)
    expect(label.width).toBeGreaterThan(40)
    expect(await text.textContent()).toBe(LONG_APPROVED)
  })
})

test.describe('details and back (scenarios 5 and 6)', () => {
  test('a row opens the details with a small map, and back returns to the same place', async ({
    page,
  }) => {
    await signIn(page, ADMIN)
    // Enough extra rows that the list scrolls. An admin's toilets are approved at once.
    const bearer = { authorization: `Bearer ${await token(page)}` }
    for (let n = 0; n < 12; n += 1) {
      const res = await page.request.post(`${API}/v1/locations`, {
        headers: bearer,
        data: { lat: 14.58 + n * 0.0007, lng: 120.97 + n * 0.0007 },
      })
      expect(res.ok()).toBe(true)
    }
    await openMap(page)
    await openList(page)
    const scroller = page.getByTestId('list-scroll')
    await scroller.evaluate((el) => (el.scrollTop = 260))
    const before = await scroller.evaluate((el) => el.scrollTop)
    expect(before).toBeGreaterThan(100)

    // A row that is already fully on screen, so clicking it does not scroll the list by itself.
    const index = await scroller.evaluate((el) => {
      const box = el.getBoundingClientRect()
      const all = Array.from(el.querySelectorAll('[data-testid="list-row"]'))
      return all.findIndex((row) => {
        const r = row.getBoundingClientRect()
        return r.top >= box.top + 4 && r.bottom <= box.bottom - 4
      })
    })
    expect(index).toBeGreaterThan(0)
    const visible = rows(page).nth(index)
    const name = (await visible.getByTestId('row-text').textContent())!
    // A click event straight on the row, so the test itself does not scroll the list first.
    await visible.getByTestId('row-open').dispatchEvent('click')
    const details = page.getByTestId('list-details')
    await expect(details).toBeVisible()
    await expect(details.locator('canvas')).toBeVisible({ timeout: 15_000 })
    await expect(details.getByTestId('details-status')).toBeVisible()
    await expect(details).toContainText(name.slice(0, 20))
    await expect(page.getByTestId('list-view')).toHaveAttribute('aria-hidden', 'true')

    await page.getByRole('button', { name: 'Back' }).click()
    await expect(details).toHaveCount(0)
    await expect(page.getByTestId('list-scroll')).toBeVisible()
    await expect.poll(() => scroller.evaluate((el) => el.scrollTop)).toBe(before)
  })

  test('the details show the bidet, floor, nearby note, other details, and status of a seeded toilet', async ({
    page,
  }) => {
    await signIn(page, USER)
    await openMap(page)
    await openList(page)
    await rowFor(page, 'Riverside Cafe').click()
    const details = page.getByTestId('list-details')
    await expect(details).toContainText('No bidet')
    await expect(details).toContainText('Floor 2')
    await expect(details).toContainText('Up the stairs on the left')
    await expect(details).toContainText('Ask the staff for the key')
    await expect(details.getByTestId('details-status')).toHaveText('Approved')
  })

  test('a user can open the details of their own pending suggestion', async ({ page }) => {
    await signIn(page, USER)
    await openMap(page)
    await openList(page)
    await rowFor(page, MINE_PENDING.text).click()
    await expect(page.getByTestId('details-status')).toHaveText('Pending')
  })
})

test.describe('staying current (scenario 7)', () => {
  test('approving a suggestion changes its row within two seconds, with no refresh', async ({
    page,
  }) => {
    await signIn(page, USER)
    await openMap(page)
    await openList(page)
    await expect(rowFor(page, MINE_PENDING.text).getByTestId('row-status')).toHaveText('Pending')
    await decide(page, MINE_PENDING.id, 'approved')
    await expect(rowFor(page, MINE_PENDING.text).getByTestId('row-status')).toHaveText('Approved', {
      timeout: 2000,
    })
  })

  test('disapproving does the same', async ({ page }) => {
    await signIn(page, USER)
    await openMap(page)
    await openList(page)
    await decide(page, MINE_PENDING.id, 'disapproved')
    await expect(rowFor(page, MINE_PENDING.text).getByTestId('row-status')).toHaveText(
      'Disapproved',
      { timeout: 2000 },
    )
  })

  test('the status in an open details view follows too', async ({ page }) => {
    await signIn(page, USER)
    await openMap(page)
    await openList(page)
    await rowFor(page, MINE_PENDING.text).click()
    await expect(page.getByTestId('details-status')).toHaveText('Pending')
    await decide(page, MINE_PENDING.id, 'approved')
    await expect(page.getByTestId('details-status')).toHaveText('Approved', { timeout: 2000 })
  })

  test('a new suggestion from the same user appears at once as Pending', async ({ page }) => {
    await signIn(page, USER)
    await openMap(page)
    await openList(page)
    const count = await rows(page).count()
    const res = await page.request.post(`${API}/v1/locations`, {
      headers: { authorization: `Bearer ${await token(page)}` },
      data: { lat: 14.61, lng: 120.99 },
    })
    expect(res.ok()).toBe(true)
    await expect(rows(page)).toHaveCount(count + 1, { timeout: 2000 })
    await expect(rows(page).first().getByTestId('row-status')).toHaveText('Pending')
  })

  test('someone else’s approval shows a signed-out reader a new row, without a refresh', async ({
    page,
  }) => {
    await page.goto('/#/map')
    await page.waitForFunction(() => window.__poopal?.map() != null, undefined, { timeout: 20_000 })
    await openList(page)
    await expect(rows(page)).toHaveCount(8)
    await decide(page, MINE_PENDING.id, 'approved')
    await expect(rows(page)).toHaveCount(9, { timeout: 2000 })
  })
})

test.describe('nothing to show (scenario 8)', () => {
  test('an empty list says so', async ({ page }) => {
    await page.route('**/v1/locations/list*', (route) =>
      route.fulfill({ json: { items: [], nextCursor: null } }),
    )
    await page.goto('/#/map')
    await page.waitForFunction(() => window.__poopal?.map() != null, undefined, { timeout: 20_000 })
    await page.getByTestId('list-button').click()
    await expect(page.getByTestId('list-empty')).toBeVisible()
    await expect(rows(page)).toHaveCount(0)
  })

  test('being offline says so and Try again works once the connection is back', async ({
    page,
  }) => {
    let down = true
    await page.route('**/v1/locations/list*', (route) => (down ? route.abort() : route.continue()))
    await page.goto('/#/map')
    await page.waitForFunction(() => window.__poopal?.map() != null, undefined, { timeout: 20_000 })
    await page.getByTestId('list-button').click()
    await expect(page.getByRole('alert')).toContainText(/offline/i)
    down = false
    await page.getByTestId('list-retry').click()
    await expect(rows(page).first()).toBeVisible()
  })
})

test.describe('closing', () => {
  test('there is no X button, and a swipe down by the handle returns to the map with its controls (FR-004c)', async ({
    page,
  }) => {
    await page.goto('/#/map')
    await page.waitForFunction(() => window.__poopal?.map() != null, undefined, { timeout: 20_000 })
    await openList(page)
    await expect(page.getByRole('button', { name: 'Close' })).toHaveCount(0)
    const handle = await page.getByTestId('drawer-handle').boundingBox()
    const x = handle!.x + handle!.width / 2
    const y = handle!.y + handle!.height / 2
    // A finger drag, sent the way a phone sends it.
    const cdp = await page.context().newCDPSession(page)
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', dy: number) =>
      cdp.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: type === 'touchEnd' ? [] : [{ x, y: y + dy }],
      })
    await touch('touchStart', 0)
    for (let dy = 25; dy <= 500; dy += 25) await touch('touchMove', dy)
    await touch('touchEnd', 500)
    await expect(page.locator('[data-slot="drawer-content"]')).toHaveCount(0)
    await expect(page.getByTestId('list-button')).toBeVisible()
    await expect(page.getByTestId('search-bar')).toBeVisible()
  })
})

// Android's back button walks the WebView history, like the browser's (T181).
test.describe('the back button', () => {
  test('closes the open drawer first and stays on the map; after that, back leaves the map', async ({
    page,
  }) => {
    await page.goto('/#/dashboard')
    // The app's first navigation replaces the entry it starts on, so wait for it before moving on.
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
    await page.getByRole('link', { name: 'Map', exact: true }).click()
    await expect(page).toHaveURL(/#\/map/)
    await page.waitForFunction(() => window.__poopal?.map() != null, undefined, { timeout: 20_000 })

    await openList(page)
    const drawer = page.locator('[data-slot="drawer-content"]')
    await expect(drawer).toBeVisible()
    await page.goBack()
    await expect(drawer).toHaveCount(0)
    await expect(page).toHaveURL(/#\/map/)

    await page.goBack()
    await expect(page).toHaveURL(/#\/dashboard/)
  })

  test('a drawer closed another way leaves no extra step behind', async ({ page }) => {
    await page.goto('/#/dashboard')
    // The app's first navigation replaces the entry it starts on, so wait for it before moving on.
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
    await page.getByRole('link', { name: 'Map', exact: true }).click()
    await expect(page).toHaveURL(/#\/map/)
    await page.waitForFunction(() => window.__poopal?.map() != null, undefined, { timeout: 20_000 })

    await openList(page)
    await page.keyboard.press('Escape')
    await expect(page.locator('[data-slot="drawer-content"]')).toHaveCount(0)
    await page.goBack()
    await expect(page).toHaveURL(/#\/dashboard/)
  })
})

/** A second, separate browser window for another person. */
async function secondWindow(page: Page) {
  const context = await page
    .context()
    .browser()!
    .newContext({
      baseURL: 'http://localhost:1420',
      viewport: { width: 360, height: 740 },
      isMobile: true,
      hasTouch: true,
    })
  return { context, page: await context.newPage() }
}

test.describe('votes (scenarios 10 to 14)', () => {
  test('an upvote counts at once, and another person’s open list shows it within two seconds', async ({
    page,
  }) => {
    const other = await secondWindow(page)
    await signIn(other.page, ADMIN)
    await openMap(other.page)
    await openList(other.page)
    await expect(rowFor(other.page, THEIRS_PENDING).getByTestId('vote-count')).toHaveText('0')

    await signIn(page, USER)
    await openMap(page)
    await openList(page)
    const row = rowFor(page, THEIRS_PENDING)
    await expect(row.getByTestId('vote-count')).toHaveText('0')
    await row.getByTestId('upvote').click()
    await expect(row.getByTestId('vote-count')).toHaveText('1')
    await expect(row.getByTestId('upvote')).toHaveAttribute('aria-pressed', 'true')
    await expect(rowFor(other.page, THEIRS_PENDING).getByTestId('vote-count')).toHaveText('1', {
      timeout: 2000,
    })

    // Tapping it again takes the vote back, and a downvote switches it.
    await row.getByTestId('upvote').click()
    await expect(row.getByTestId('vote-count')).toHaveText('0')
    await row.getByTestId('downvote').click()
    await expect(row.getByTestId('vote-count')).toHaveText('-1')
    await expect(rowFor(other.page, THEIRS_PENDING).getByTestId('vote-count')).toHaveText('-1', {
      timeout: 2000,
    })
    await other.context.close()
  })

  test('a vote survives closing and opening the list again', async ({ page }) => {
    await signIn(page, USER)
    await openMap(page)
    await openList(page)
    await rowFor(page, THEIRS_PENDING).getByTestId('upvote').click()
    await expect(rowFor(page, THEIRS_PENDING).getByTestId('vote-count')).toHaveText('1')
    await page.keyboard.press('Escape')
    await openList(page)
    await expect(rowFor(page, THEIRS_PENDING).getByTestId('upvote')).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })

  test('the user’s own suggestion and approved toilets have their vote buttons off', async ({
    page,
  }) => {
    await signIn(page, USER)
    await openMap(page)
    await openList(page)
    await expect(rowFor(page, MINE_PENDING.text).getByTestId('upvote')).toBeDisabled()
    await expect(rowFor(page, 'Plaza Lawton').getByTestId('downvote')).toBeDisabled()
  })

  test('a signed-out visitor sees no vote buttons', async ({ page }) => {
    await page.goto('/#/map')
    await page.waitForFunction(() => window.__poopal?.map() != null, undefined, { timeout: 20_000 })
    await openList(page)
    await expect(page.getByTestId('upvote')).toHaveCount(0)
  })

  test('the vote buttons fit a 360 pixel row with the text and status', async ({ page }) => {
    await signIn(page, USER)
    await openMap(page)
    await openList(page)
    const row = rowFor(page, THEIRS_PENDING)
    const box = (await row.boundingBox())!
    const down = (await row.getByTestId('downvote').boundingBox())!
    expect(down.x + down.width).toBeLessThanOrEqual(box.x + box.width)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  })
})

test.describe('sliding details (scenarios 5 and 6; FR-051)', () => {
  test('the details slide in from the right, and slide back out to the right', async ({ page }) => {
    await signIn(page, USER)
    await openMap(page)
    await openList(page)
    // Each animation is noted as it starts, since on a slow machine it can be over before a check could see it.
    await page.evaluate(() => {
      const seen: { name: string; ms: number }[] = []
      ;(window as unknown as { slides: typeof seen }).slides = seen
      document.addEventListener('animationstart', (event) => {
        const el = event.target as HTMLElement
        if (el.dataset.testid !== 'details-slide') return
        seen.push({
          // Scoped styles add a hash to the keyframes' name.
          name: event.animationName.replace(/-[0-9a-f]{6,}$/, ''),
          ms: parseFloat(getComputedStyle(el).animationDuration) * 1000,
        })
      })
    })
    const slides = () =>
      page.evaluate(() => (window as unknown as { slides: { name: string; ms: number }[] }).slides)
    await rowFor(page, 'Riverside Cafe').click()
    const details = page.getByTestId('details-slide')
    await expect(details).toBeVisible()
    await expect.poll(async () => (await slides()).map((a) => a.name)).toContain('details-slide-in')
    const opening = (await slides()).find((a) => a.name === 'details-slide-in')!
    expect(opening.ms).toBeGreaterThanOrEqual(150)
    expect(opening.ms).toBeLessThanOrEqual(300)
    await page.getByRole('button', { name: 'Back' }).click()
    await expect
      .poll(async () => (await slides()).map((a) => a.name))
      .toContain('details-slide-out')
    await expect(details).toHaveCount(0)
    await expect(rowFor(page, 'Riverside Cafe')).toBeVisible()
  })
})

test.describe('View in Map (scenarios 15 to 17; FR-051a, FR-051b)', () => {
  const open = async (page: Page, text: string) => {
    await signIn(page, USER)
    await openMap(page)
    await openList(page)
    await rowFor(page, text).click()
    await expect(page.getByTestId('view-in-map')).toBeVisible()
  }
  const drawer = (page: Page) => page.locator('[data-slot="drawer-content"]')

  test('closes the drawer and shows the pin of a pending suggestion on the map, with the controls away', async ({
    page,
  }) => {
    await open(page, THEIRS_PENDING)
    await page.getByTestId('view-in-map').click()
    await expect(drawer(page)).toHaveCount(0)
    await expect(page.getByTestId('view-back')).toBeVisible()
    await expect(page.getByTestId('view-handle')).toBeVisible()
    await expect(page.getByTestId('search-bar')).toHaveAttribute('data-hidden', 'true')
    await expect(page.locator('nav[aria-label="Main"]')).toHaveAttribute('data-hidden', 'true')
    // The pin is shown even though the suggestion is not on the map for everyone, and the map goes to it.
    await expect
      .poll(() => page.evaluate(() => window.__poopal!.map()!.pin()))
      .toEqual({ lat: 14.6021, lng: 120.9879 })
    await expect
      .poll(async () => {
        const c = await page.evaluate(() => window.__poopal!.map()!.center())
        return Math.abs(c.lat - 14.6021) + Math.abs(c.lng - 120.9879)
      })
      .toBeLessThan(0.001)
  })

  test('Back reopens the drawer on the same details and takes the pin away', async ({ page }) => {
    await open(page, THEIRS_PENDING)
    await page.getByTestId('view-in-map').click()
    await expect(drawer(page)).toHaveCount(0)
    await page.getByTestId('view-back').click()
    await expect(page.getByTestId('list-details')).toContainText(THEIRS_PENDING)
    expect(await page.evaluate(() => window.__poopal!.map()!.pin())).toBeNull()
    // Back from the details still returns to the list.
    await page.getByRole('button', { name: 'Back' }).click()
    await expect(rowFor(page, THEIRS_PENDING)).toBeVisible()
  })

  test('the device back button reopens the details too', async ({ page }) => {
    await open(page, 'Riverside Cafe')
    await page.getByTestId('view-in-map').click()
    await expect(drawer(page)).toHaveCount(0)
    await page.goBack()
    await expect(page.getByTestId('list-details')).toContainText('Riverside Cafe')
    await expect(page).toHaveURL(/#\/map/)
  })

  test('a swipe up from the handle at the bottom reopens the details', async ({ page }) => {
    await open(page, 'Riverside Cafe')
    await page.getByTestId('view-in-map').click()
    await expect(drawer(page)).toHaveCount(0)
    const handle = (await page.getByTestId('view-handle').boundingBox())!
    const x = handle.x + handle.width / 2
    const y = handle.y + handle.height / 2
    const cdp = await page.context().newCDPSession(page)
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', dy: number) =>
      cdp.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: type === 'touchEnd' ? [] : [{ x, y: y - dy }],
      })
    await touch('touchStart', 0)
    for (let dy = 20; dy <= 160; dy += 20) await touch('touchMove', dy)
    await touch('touchEnd', 160)
    await expect(page.getByTestId('list-details')).toContainText('Riverside Cafe')
  })

  test('tapping a toilet while viewing does not open it', async ({ page }) => {
    await open(page, 'Riverside Cafe')
    await page.getByTestId('view-in-map').click()
    await expect(drawer(page)).toHaveCount(0)
    await expect
      .poll(() => page.evaluate(() => window.__poopal!.map()!.rendered().toilets.length), {
        timeout: 20_000,
      })
      .toBeGreaterThan(0)
    const at = await page.evaluate(() => window.__poopal!.map()!.rendered().toilets[0]!)
    const box = (await page.locator('canvas').first().boundingBox())!
    await page.mouse.click(box.x + at.x, box.y + at.y)
    await page.waitForTimeout(500)
    await expect(page.getByTestId('details-drawer')).toHaveCount(0)
    await expect(page.getByTestId('view-back')).toBeVisible()
  })
})
