// Browsing the map in a real browser (US4 scenarios 1 to 11). Needs the services and sample data from
// `pnpm env:reset`. The eight seeded toilets sit around central Manila, which is also the fake position.
import { expect, test, type Page } from '@playwright/test'

const PLAZA = '00000000-0000-4000-8000-000000000101'
const MALL = '00000000-0000-4000-8000-000000000102'
const ZOOMED_IN = 17
const ZOOMED_OUT = 10

async function openMap(page: Page) {
  await page.goto('/#/map')
  await page.waitForFunction(() => window.__poopal?.map() != null, undefined, { timeout: 20_000 })
  // Wait for toilets to be drawn, not just for the map to exist.
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const r = window.__poopal!.map()!.rendered()
          return r.clusters.length + r.toilets.length
        }),
      { timeout: 20_000 },
    )
    .toBeGreaterThan(0)
}

const rendered = (page: Page) => page.evaluate(() => window.__poopal!.map()!.rendered())
const setZoom = (page: Page, zoom: number) =>
  page.evaluate((z) => window.__poopal!.map()!.setZoom(z), zoom)
const moveTo = (page: Page, lat: number, lng: number, zoom: number) =>
  page.evaluate(([a, b, z]) => window.__poopal!.map()!.moveTo(a!, b!, z), [lat, lng, zoom] as const)

async function tapToilet(page: Page, id: string) {
  const at = await page.evaluate((target) => window.__poopal!.map()!.pointOf(target), id)
  expect(at, `toilet ${id} is on screen`).not.toBeNull()
  const box = (await page.locator('canvas').first().boundingBox())!
  await page.mouse.click(box.x + at!.x, box.y + at!.y)
}

const drawer = (page: Page) => page.locator('[data-slot="drawer-content"]')
const icon = (page: Page) => page.getByTestId('entered-here')

test.describe('the map screen', () => {
  test('fills the screen, with a pill search bar floating on top and toilet icons drawn', async ({
    page,
  }) => {
    await openMap(page)
    const bar = page.getByTestId('search-bar')
    await expect(bar).toBeVisible()
    const box = (await bar.boundingBox())!
    // The search bar spans the screen; the locations button moved to the bottom right (FR-048, T192).
    expect(box.x).toBeLessThan(24)
    expect(box.x + box.width).toBeGreaterThan(330)
    expect(box.y).toBeLessThan(40)
    expect(await bar.evaluate((el) => getComputedStyle(el).borderRadius)).not.toBe('0px')
    const map = (await page.locator('canvas').first().boundingBox())!
    expect(map.height).toBeGreaterThanOrEqual(700)
    const { toilets, clusters } = await rendered(page)
    expect(toilets.length + clusters.length).toBeGreaterThan(0)
  })

  test('shows no message where no toilets are saved (FR-031, T192)', async ({ page }) => {
    await openMap(page)
    await moveTo(page, -40, -170, 12)
    await expect.poll(async () => (await rendered(page)).toilets.length).toBe(0)
    await page.waitForTimeout(1000)
    await expect(page.getByText(/no toilets/i)).toHaveCount(0)
  })

  test('the locations button sits right above the add button, the same size (FR-048, T192)', async ({
    page,
  }) => {
    await openMap(page)
    const list = (await page.getByTestId('list-button').boundingBox())!
    const add = (await page.getByTestId('add-button').boundingBox())!
    expect(Math.abs(list.width - add.width)).toBeLessThan(1)
    expect(Math.abs(list.height - add.height)).toBeLessThan(1)
    expect(Math.abs(list.x + list.width - (add.x + add.width))).toBeLessThan(1)
    expect(list.y + list.height).toBeLessThanOrEqual(add.y)
    // The gap between the two matches their distance from the screen's right edge.
    const rightMargin = 360 - (add.x + add.width)
    expect(Math.abs(add.y - (list.y + list.height) - rightMargin)).toBeLessThan(1)
  })

  test('the add and locations buttons use the page color with a dark icon (FR-039, T192)', async ({
    page,
  }) => {
    await openMap(page)
    const page_ = await page.evaluate(() => getComputedStyle(document.body).backgroundColor)
    for (const id of ['add-button', 'list-button']) {
      const colors = await page.getByTestId(id).evaluate((el) => {
        const style = getComputedStyle(el)
        return { background: style.backgroundColor, icon: style.color }
      })
      expect(colors.background, id).toBe(page_)
      // A dark icon: every channel of the icon color is low.
      const channels = colors.icon
        .match(/\d+(\.\d+)?/g)!
        .slice(0, 3)
        .map(Number)
      expect(Math.max(...channels), id).toBeLessThan(80)
    }
  })
})

test.describe('clusters (scenario 2)', () => {
  test('zoomed out, nearby toilets merge into one icon with a count badge, and split when zoomed in', async ({
    page,
  }) => {
    await openMap(page)
    await setZoom(page, ZOOMED_OUT)
    await expect.poll(async () => (await rendered(page)).clusters.length).toBeGreaterThan(0)
    const out = await rendered(page)
    const total = out.clusters.reduce((sum, c) => sum + c.count, 0) + out.toilets.length
    expect(total).toBeGreaterThanOrEqual(8)
    expect(out.clusters.some((c) => c.count > 1)).toBe(true)

    await setZoom(page, ZOOMED_IN)
    await expect.poll(async () => (await rendered(page)).toilets.length).toBeGreaterThan(0)
  })

  test('the badge shows how many toilets a cluster holds', async ({ page }) => {
    await openMap(page)
    await setZoom(page, ZOOMED_OUT)
    await expect.poll(async () => (await rendered(page)).clusters.length).toBeGreaterThan(0)
    const { clusters } = await rendered(page)
    expect(clusters.every((c) => Number.isInteger(c.count) && c.count >= 2)).toBe(true)
  })

  test('tapping a cluster zooms in on it', async ({ page }) => {
    await openMap(page)
    await setZoom(page, ZOOMED_OUT)
    await expect.poll(async () => (await rendered(page)).clusters.length).toBeGreaterThan(0)
    const before = await page.evaluate(() => window.__poopal!.map()!.zoom())
    const cluster = (await rendered(page)).clusters[0]!
    const box = (await page.locator('canvas').first().boundingBox())!
    await page.mouse.click(box.x + cluster.x, box.y + cluster.y)
    await expect
      .poll(() => page.evaluate(() => window.__poopal!.map()!.zoom()), { timeout: 8000 })
      .toBeGreaterThan(before + 0.5)
  })
})

test.describe('the details drawer (scenarios 3 to 8)', () => {
  test.beforeEach(async ({ page }) => {
    await openMap(page)
    await moveTo(page, 14.5991, 120.9838, ZOOMED_IN)
    await expect
      .poll(async () => (await rendered(page)).toilets.some((t) => t.id === PLAZA))
      .toBe(true)
  })

  test('tapping a toilet opens a half-screen drawer with its details', async ({ page }) => {
    await tapToilet(page, PLAZA)
    await expect(drawer(page)).toBeVisible()
    await expect(drawer(page)).toContainText('Plaza Lawton Public Restroom')
    await expect(drawer(page)).toContainText('Has a bidet')
    await expect(drawer(page)).toContainText('Ground floor')
    await expect(drawer(page)).toContainText('Across from the post office')
    await expect(drawer(page)).toContainText('Clean, small fee at the door')
    const height = (await drawer(page).boundingBox())!.height
    const viewport = page.viewportSize()!.height
    expect(height / viewport).toBeGreaterThan(0.4)
    expect(height / viewport).toBeLessThan(0.6)
  })

  test('shows "N have entered here" at the top right, grayed out when you have not been there, and it is not a button', async ({
    page,
  }) => {
    await tapToilet(page, PLAZA)
    await expect(icon(page)).toBeVisible()
    // The number depends on who logged an entry here earlier, so the wording may be singular or plural.
    await expect(icon(page)).toContainText(/\d+ (has|have) entered here/)
    await expect(icon(page)).toHaveAttribute('data-active', 'false')
    expect(await icon(page).evaluate((el) => el.closest('button') === null)).toBe(true)
    const box = (await icon(page).boundingBox())!
    expect(box.x + box.width / 2).toBeGreaterThan(page.viewportSize()!.width / 2)
    await icon(page).click({ force: true })
    await expect(drawer(page)).toBeVisible()
    await expect(icon(page)).toHaveAttribute('data-active', 'false')
  })

  test('closing the drawer returns to the map', async ({ page }) => {
    await tapToilet(page, PLAZA)
    await expect(drawer(page)).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(drawer(page)).toHaveCount(0)
  })

  test('logging an entry at a toilet turns its icon active and raises the number (scenarios 7 and 8)', async ({
    page,
  }) => {
    await page.goto('/#/dashboard')
    await page.waitForFunction(() => window.__poopal !== undefined)
    await page.evaluate(async () => {
      await window.__poopal!.clear()
      // Only the app's own keys: the device database lives in localStorage too, and must stay.
      for (const key of ['poopal.token', 'poopal.profile', 'poopal.dark'])
        localStorage.removeItem(key)
    })
    await page.reload()
    await page.getByRole('button', { name: 'Log new entry' }).click()
    await page.getByRole('radio', { name: /Plaza Lawton/ }).click()
    await page.getByRole('button', { name: 'Save entry' }).click()
    await expect(page.getByTestId('count')).toHaveText('1')

    await page.getByRole('link', { name: 'Map' }).click()
    // The old screen fades out first, so wait for this one before using the map handle.
    await expect(page.getByTestId('search-bar')).toBeVisible()
    await page.waitForFunction(() => window.__poopal?.map() != null)
    await moveTo(page, 14.5991, 120.9838, ZOOMED_IN)
    await expect
      .poll(async () => (await rendered(page)).toilets.some((t) => t.id === PLAZA))
      .toBe(true)
    await tapToilet(page, PLAZA)
    await expect(icon(page)).toHaveAttribute('data-active', 'true')

    // Deleting that entry turns the icon gray again.
    await page.keyboard.press('Escape')
    await page.getByRole('link', { name: 'Dashboard' }).click()
    await page
      .getByTestId('history-row')
      .first()
      .getByRole('button', { name: 'Delete entry' })
      .click()
    await expect(page.getByTestId('count')).toHaveText('0')
    await page.getByRole('link', { name: 'Map' }).click()
    // The old screen fades out first, so wait for this one before using the map handle.
    await expect(page.getByTestId('search-bar')).toBeVisible()
    await page.waitForFunction(() => window.__poopal?.map() != null)
    await moveTo(page, 14.5991, 120.9838, ZOOMED_IN)
    await expect
      .poll(async () => (await rendered(page)).toilets.some((t) => t.id === PLAZA))
      .toBe(true)
    await tapToilet(page, PLAZA)
    await expect(icon(page)).toHaveAttribute('data-active', 'false')
  })

  test('another toilet shows its own details', async ({ page }) => {
    await moveTo(page, 14.5979, 120.9831, ZOOMED_IN)
    await expect
      .poll(async () => (await rendered(page)).toilets.some((t) => t.id === MALL))
      .toBe(true)
    await tapToilet(page, MALL)
    await expect(drawer(page)).toContainText('City Mall')
  })
})

test.describe('the search bar (scenario 9)', () => {
  test('moves the map to a place that was searched for, only when submitted', async ({ page }) => {
    await openMap(page)
    const searches: string[] = []
    page.on('request', (request) => {
      if (request.url().includes('/v1/geocode')) searches.push(request.url())
    })
    const input = page.getByTestId('search-bar').getByRole('searchbox')
    await input.pressSequentially('plaza', { delay: 50 })
    await page.waitForTimeout(400)
    expect(searches).toHaveLength(0)
    await input.press('Enter')
    await expect.poll(() => searches.length).toBeGreaterThan(0)
  })

  test('finds a saved toilet by name, opens its details, and moves the map to it', async ({
    page,
  }) => {
    await openMap(page)
    await page.getByTestId('search-bar').getByRole('searchbox').fill('Lucky Chinatown')
    await page.getByTestId('search-submit').click()
    // Several matches are listed, saved toilets first. Choosing the toilet opens its details.
    const results = page.getByTestId('search-result')
    await expect(results.first()).toContainText('Lucky Chinatown Mall', { timeout: 15_000 })
    await expect(results.first()).toContainText('Toilet')
    await results.first().click()
    await expect(drawer(page)).toBeVisible({ timeout: 15_000 })
    await expect(drawer(page)).toContainText('Lucky Chinatown Mall')
    // A toilet is shown at street level, and never closer (FR-036, T193).
    await expect
      .poll(() => page.evaluate(() => window.__poopal!.map()!.zoom()))
      .toBeGreaterThan(15.5)
    await page.waitForTimeout(800)
    expect(await page.evaluate(() => window.__poopal!.map()!.zoom())).toBeLessThanOrEqual(16)
  })

  test('a city fits the screen as a whole, not a close-up (FR-036, T193)', async ({ page }) => {
    // The provider's answer for "Cebu", with the area the city covers.
    await page.route('**/v1/geocode?**', (route) =>
      route.fulfill({
        json: {
          places: [
            {
              name: 'Cebu City, Cebu, Philippines',
              lat: 10.3157,
              lng: 123.8854,
              bounds: { south: 10.25, north: 10.5, west: 123.75, east: 123.95 },
            },
          ],
          locations: [],
        },
      }),
    )
    await openMap(page)
    await page.getByTestId('search-bar').getByRole('searchbox').fill('Cebu')
    await page.getByTestId('search-submit').click()
    await expect
      .poll(
        async () => {
          const view = await page.evaluate(() => {
            const m = window.__poopal!.map()!
            return { zoom: m.zoom(), center: m.center() }
          })
          return (
            Math.abs(view.center.lat - 10.375) < 0.1 && Math.abs(view.center.lng - 123.85) < 0.1
          )
        },
        { timeout: 10_000 },
      )
      .toBe(true)
    // The whole city in view means a regional zoom, far from street level.
    expect(await page.evaluate(() => window.__poopal!.map()!.zoom())).toBeLessThan(13)
  })

  test('says so when nothing matches', async ({ page }) => {
    await openMap(page)
    await page.getByTestId('search-bar').getByRole('searchbox').fill('qqqzzzxxxwwwvvv')
    await page.getByTestId('search-submit').click()
    await expect(page.getByText(/nothing found|isn't available/i)).toBeVisible({ timeout: 15_000 })
  })
})

test.describe('when the toilets cannot be loaded', () => {
  test('a banner at the top says so, offers another try, and closes by itself (FR-004a, FR-004b)', async ({
    page,
    context,
  }) => {
    await openMap(page)
    await context.setOffline(true)
    await moveTo(page, -10, 100, 11)
    const banner = page.getByTestId('toilets-banner')
    await expect(banner).toContainText(/can't load toilets/i, { timeout: 15_000 })
    const box = (await banner.boundingBox())!
    const bar = (await page.getByTestId('search-bar').boundingBox())!
    expect(box.y).toBeGreaterThanOrEqual(bar.y + bar.height)
    expect(box.y).toBeLessThan(200)
    await expect(banner.getByTestId('banner-countdown')).toBeVisible()
    await expect(banner).toHaveCount(0, { timeout: 7_000 })
    // Loading fails again on the next move, so the banner comes back.
    await moveTo(page, -11, 101, 11)
    await expect(banner).toBeVisible({ timeout: 15_000 })
    await context.setOffline(false)
    await banner.getByTestId('retry').click()
    await expect(banner).toHaveCount(0, { timeout: 15_000 })
  })
})

// FR-033 to FR-033b (T194): the map stays in charge while a toilet's drawer is open.
test.describe('the map while a toilet is open (FR-033 to FR-033b)', () => {
  test.beforeEach(async ({ page }) => {
    await openMap(page)
    await moveTo(page, 14.5985, 120.9835, 16)
    await expect
      .poll(async () => {
        const ids = (await rendered(page)).toilets.map((t) => t.id)
        return ids.includes(PLAZA) && ids.includes(MALL)
      })
      .toBe(true)
  })

  test('a tapped toilet glides to the middle of the map above the drawer, and nothing is dimmed', async ({
    page,
  }) => {
    await tapToilet(page, PLAZA)
    await expect(drawer(page)).toContainText('Plaza Lawton Public Restroom')
    await expect(page.locator('[data-slot="drawer-overlay"]')).toHaveCount(0)
    const top = (await drawer(page).boundingBox())!.y
    await expect
      .poll(
        async () => {
          const at = await page.evaluate((id) => window.__poopal!.map()!.pointOf(id), PLAZA)
          return at !== null && Math.abs(at.x - 180) < 12 && Math.abs(at.y - top / 2) < 24
        },
        { timeout: 5_000 },
      )
      .toBe(true)
  })

  test('the map above the open drawer can still be dragged, and the drawer stays open', async ({
    page,
  }) => {
    await tapToilet(page, PLAZA)
    await expect(drawer(page)).toBeVisible()
    await page.waitForTimeout(800)
    const before = await page.evaluate(() => window.__poopal!.map()!.center())
    await page.mouse.move(120, 160)
    await page.mouse.down()
    await page.mouse.move(200, 220, { steps: 10 })
    await page.mouse.up()
    await expect
      .poll(async () => {
        const after = await page.evaluate(() => window.__poopal!.map()!.center())
        return Math.abs(after.lng - before.lng) + Math.abs(after.lat - before.lat)
      })
      .toBeGreaterThan(0.0001)
    await expect(drawer(page)).toContainText('Plaza Lawton Public Restroom')
  })

  test('tapping another toilet closes the open drawer first, then opens the new one', async ({
    page,
  }) => {
    await tapToilet(page, PLAZA)
    await expect(drawer(page)).toContainText('Plaza Lawton Public Restroom')
    await page.waitForTimeout(800)
    // Record every change to the open drawers from here on.
    await page.evaluate(() => {
      const w = window as unknown as { __drawerLog: string[] }
      w.__drawerLog = []
      const snapshot = () => {
        const open = Array.from(
          document.querySelectorAll('[data-slot="drawer-content"][data-state="open"]'),
        ).map((el) => el.querySelector('h2')?.textContent?.trim() ?? '?')
        const entry = open.length === 0 ? 'none' : open.join(' + ')
        if (w.__drawerLog.at(-1) !== entry) w.__drawerLog.push(entry)
      }
      new MutationObserver(snapshot).observe(document.body, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ['data-state'],
      })
      snapshot()
    })
    await tapToilet(page, MALL)
    await expect(drawer(page)).toContainText('City Mall', { timeout: 10_000 })
    const log = await page.evaluate(
      () => (window as unknown as { __drawerLog: string[] }).__drawerLog,
    )
    expect(
      log.some((entry) => entry.includes(' + ')),
      log.join(' | '),
    ).toBe(false)
    const closed = log.indexOf('none')
    const opened = log.findIndex((entry) => entry.includes('City Mall'))
    expect(log[0], log.join(' | ')).toContain('Plaza Lawton')
    expect(closed, log.join(' | ')).toBeGreaterThan(0)
    expect(opened, log.join(' | ')).toBeGreaterThan(closed)
  })
})
