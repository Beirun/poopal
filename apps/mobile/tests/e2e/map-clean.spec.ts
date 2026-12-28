// The map screen shows only the map, the search bar, and the toilets: no zoom buttons, no locate button,
// and no credit label sitting on the map. (Pinch and scroll still zoom.)
import { expect, test } from '@playwright/test'

test('the map has no zoom buttons, locate button, or credit label', async ({ page }) => {
  await page.goto('/#/map')
  await page.waitForFunction(() => window.__poopal?.map() != null, undefined, { timeout: 20_000 })
  await page.waitForTimeout(1500)
  await expect(page.locator('canvas').first()).toBeVisible()

  await expect(page.locator('.maplibregl-ctrl-zoom-in')).toHaveCount(0)
  await expect(page.locator('.maplibregl-ctrl-zoom-out')).toHaveCount(0)
  await expect(page.locator('.maplibregl-ctrl-geolocate')).toHaveCount(0)
  await expect(
    page.getByRole('button', { name: /zoom in|zoom out|find my location|locate/i }),
  ).toHaveCount(0)
  await expect(page.locator('.maplibregl-ctrl-attrib')).toHaveCount(0)
  await expect(page.getByText(/openstreetmap|©|carto/i)).toHaveCount(0)
})

test('the map can still be zoomed with the code that pinch and scroll use', async ({ page }) => {
  await page.goto('/#/map')
  await page.waitForFunction(() => window.__poopal?.map() != null, undefined, { timeout: 20_000 })
  const before = await page.evaluate(() => window.__poopal!.map()!.zoom())
  await page.evaluate(() => window.__poopal!.map()!.setZoom(10))
  const after = await page.evaluate(() => window.__poopal!.map()!.zoom())
  expect(after).not.toBe(before)
})

// The map's look is openstreetmap-style, bundled in the app (T184): its icons load from the app, its tiles and
// fonts from OpenFreeMap, and nothing from GitHub or CARTO, in the light and the dark theme.
for (const theme of ['light', 'dark'] as const) {
  test(`the ${theme} map loads its bundled style and OpenFreeMap tiles, and nothing from GitHub or CARTO`, async ({
    page,
  }) => {
    const requested: string[] = []
    page.on('request', (r) => requested.push(r.url()))
    const failed: string[] = []
    page.on('requestfailed', (r) => failed.push(r.url()))
    // A font the tile host does not serve answers 404, and the labels fall back to the device's own font.
    const refused: string[] = []
    page.on('response', (r) => {
      if (r.url().startsWith('https://tiles.openfreemap.org/') && r.status() >= 400)
        refused.push(`${r.status()} ${decodeURIComponent(r.url())}`)
    })
    if (theme === 'dark') {
      // The app keeps the setting in its device database, so it is switched on the way a user does it.
      await page.goto('/#/settings')
      await page.getByRole('switch', { name: 'Dark mode' }).click()
      await expect(page.locator('html')).toHaveClass(/dark/)
      await page.getByRole('link', { name: 'Map', exact: true }).click()
    } else {
      await page.goto('/#/map?pos=14.5995,120.9842')
    }
    await page.waitForFunction(() => window.__poopal?.map() != null, undefined, { timeout: 20_000 })
    await expect
      .poll(() => requested.filter((u) => u.startsWith('https://tiles.openfreemap.org/')).length, {
        timeout: 20_000,
      })
      .toBeGreaterThan(0)
    await expect
      .poll(() => requested.some((u) => u.includes(`/map/sprites/roadmap-${theme}`)), {
        timeout: 20_000,
      })
      .toBe(true)
    expect(requested.filter((u) => /raw\.githubusercontent\.com|cartocdn\.com/.test(u))).toEqual([])
    expect(failed.filter((u) => u.includes('/map/sprites/'))).toEqual([])
    // Zoomed out, the seeded toilets cluster, and the cluster badges ask for their own font.
    await page.evaluate(() => window.__poopal!.map()!.setZoom(11))
    await page.waitForTimeout(4000)
    expect(refused).toEqual([])
  })
}

// The map follows the app's dark mode switch, not the device's appearance setting (FR-031a, T190). Before, a
// light app on a device set to dark showed the dark map, because the page carried no theme class when light.
test('a device set to dark still gets the light map while the app is light', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  const sprites: string[] = []
  page.on('request', (r) => {
    if (r.url().includes('/map/sprites/')) sprites.push(r.url())
  })
  await page.goto('/#/map?pos=14.5995,120.9842')
  await page.waitForFunction(() => window.__poopal?.map() != null, undefined, { timeout: 20_000 })
  await expect.poll(() => sprites.length, { timeout: 20_000 }).toBeGreaterThan(0)
  expect(
    sprites.every((u) => u.includes('roadmap-light')),
    sprites.join(' '),
  ).toBe(true)
  await expect(page.locator('html')).not.toHaveClass(/(^|\s)dark(\s|$)/)
})

// The search bar is one color from edge to edge, the same as the round buttons, in both themes (FR-030a).
// In dark mode the text field inside it used to keep its own lighter fill.
for (const theme of ['light', 'dark'] as const) {
  test(`in the ${theme} theme the search bar is one even color that matches the round buttons`, async ({
    page,
  }) => {
    if (theme === 'dark') {
      await page.goto('/#/settings')
      await page.getByRole('switch', { name: 'Dark mode' }).click()
      await expect(page.locator('html')).toHaveClass(/dark/)
      await page.getByRole('link', { name: 'Map', exact: true }).click()
    } else {
      await page.goto('/#/map')
    }
    const bar = page.getByTestId('search-bar')
    await expect(bar).toBeVisible()
    const colors = await page.evaluate(() => {
      const bg = (el: Element | null) => (el ? getComputedStyle(el).backgroundColor : null)
      const form = document.querySelector('[data-testid="search-bar"]')
      return {
        bar: bg(form),
        field: bg(form?.querySelector('input') ?? null),
        button: bg(document.querySelector('[data-testid="list-button"]')),
      }
    })
    expect(colors.field).toBe('rgba(0, 0, 0, 0)')
    expect(colors.bar).toBe(colors.button)
  })
}
