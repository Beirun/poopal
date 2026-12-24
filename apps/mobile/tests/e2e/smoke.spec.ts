import { expect, test } from '@playwright/test'

test('the app loads with the tab bar, and a tab opens its screen', async ({ page }) => {
  await page.goto('/')
  const tabs = page.getByRole('navigation', { name: 'Main' })
  await expect(tabs.getByRole('link')).toHaveText(['Dashboard', 'Map', 'Settings'])
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
  await tabs.getByRole('link', { name: 'Settings' }).click()
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()
})
