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
