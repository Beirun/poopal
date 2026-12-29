// The Privacy Policy and the Terms and Conditions, opened from Settings (US9 scenario 26; FR-076a).
import { expect, test } from '@playwright/test'

for (const [name, path] of [
  ['Privacy Policy', 'privacy'],
  ['Terms and Conditions', 'terms'],
] as const) {
  test(`${name} opens from Settings signed out, works offline, and Back returns`, async ({
    page,
    context,
  }) => {
    await page.goto('/#/settings')
    await expect(page.getByTestId('dark-row')).toBeVisible()
    await context.setOffline(true)
    await page.getByRole('link', { name }).click()
    await expect(page).toHaveURL(new RegExp(`#/settings/${path}`))
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(name)
    await expect(page.getByTestId('policy-updated')).toBeVisible()
    expect(await page.locator('h2').count()).toBeGreaterThan(3)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
    await page.getByRole('button', { name: 'Back' }).click()
    await expect(page).toHaveURL(/#\/settings$/)
    await context.setOffline(false)
  })
}
