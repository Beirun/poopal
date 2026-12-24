// A toast has to land at the top of the screen, not just carry a "top" label. The library only positions the
// toaster when its stylesheet is loaded, so this checks where the toast really appears. It uses the real app.
import { expect, test } from '@playwright/test'

test('a toast appears at the top of the screen, centred, under any screen', async ({ page }) => {
  await page.goto('/#/sign-in')
  await page.waitForFunction(() => window.__poopal !== undefined)
  // Raise a toast through the app's own toaster.
  await page.evaluate(() => window.__poopal!.toast('Hello from a test'))
  const toast = page.locator('[data-sonner-toast]').first()
  await expect(toast).toContainText('Hello from a test')
  const box = (await toast.boundingBox())!
  const viewport = page.viewportSize()!
  expect(box.y, 'the toast is in the top quarter of the screen').toBeLessThan(viewport.height / 4)
  const centre = box.x + box.width / 2
  expect(Math.abs(centre - viewport.width / 2), 'the toast is centred').toBeLessThan(20)
})

test('the toaster itself is fixed to the top of the screen', async ({ page }) => {
  await page.goto('/#/dashboard')
  const toaster = page.locator('[data-sonner-toaster]').first()
  await expect(toaster).toHaveAttribute('data-y-position', 'top')
  await expect.poll(() => toaster.evaluate((el) => getComputedStyle(el).position)).toBe('fixed')
  const top = await toaster.evaluate((el) => getComputedStyle(el).top)
  expect(top, 'anchored to the top edge, not the bottom').not.toBe('auto')
})
