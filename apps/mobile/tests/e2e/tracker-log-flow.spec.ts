// US1 scenario 1: Log new entry, choose a place, Save entry, and the history and count update (SC-001).
// Choosing Home needs no server, so this works without the API running.
import { expect, test } from '@playwright/test'

test('logging an entry shows in the history and the count within a second', async ({ page }) => {
  await page.goto('/#/dashboard')
  await page.waitForFunction(() => window.__poopal !== undefined)
  await page.evaluate(() => window.__poopal!.clear())
  await page.reload()
  await expect(page.getByTestId('count')).toHaveText('0')

  await page.getByRole('button', { name: 'Log new entry' }).click()
  await page.getByRole('radio', { name: 'Home' }).click()
  const started = Date.now()
  await page.getByRole('button', { name: 'Save entry' }).click()
  await expect(page.getByTestId('count')).toHaveText('1', { timeout: 1000 })
  await expect(page.getByTestId('history-row')).toHaveCount(1)
  await expect(page.getByTestId('history-row').first()).toContainText('Home')
  expect(Date.now() - started).toBeLessThan(1500)
  await expect(page.getByRole('radio', { name: 'Home' })).toHaveCount(0)
})
