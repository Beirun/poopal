// How long the main tasks take, against the success criteria (SC-005, SC-006, SC-020). A person is slower than a
// script, so these are the app's share of the time: they have to fit well inside each limit.
// Needs the services and sample data from `pnpm env:reset`, and Mailpit for the password reset.
import { expect, test, type Page } from '@playwright/test'

const API = 'http://localhost:8787'
const MAILPIT = 'http://localhost:8025/api/v1'
const PASSWORD = 'poopal-dev-1234'
const PLAZA = '00000000-0000-4000-8000-000000000101'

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

test('a nearby toilet’s details open within 10 seconds of opening the Map tab (SC-005)', async ({
  page,
}) => {
  await page.goto('/#/dashboard')
  await expect(page.getByTestId('count')).toBeVisible()
  const started = Date.now()
  await page.getByRole('link', { name: 'Map' }).click()
  await page.waitForFunction(() => window.__poopal?.map() != null, undefined, { timeout: 10_000 })
  await page.evaluate(() => window.__poopal!.map()!.moveTo(14.5991, 120.9838, 17))
  await expect
    .poll(() => page.evaluate((id) => window.__poopal!.map()!.pointOf(id), PLAZA), {
      timeout: 10_000,
    })
    .not.toBeNull()
  const at = (await page.evaluate((id) => window.__poopal!.map()!.pointOf(id), PLAZA))!
  const box = (await page.locator('canvas').first().boundingBox())!
  await page.mouse.click(box.x + at.x, box.y + at.y)
  await expect(page.locator('[data-slot="drawer-content"]')).toContainText('Plaza Lawton', {
    timeout: 10_000,
  })
  const seconds = (Date.now() - started) / 1000
  console.log(`SC-005: details open after ${seconds.toFixed(1)} s`)
  expect(seconds).toBeLessThan(10)
})

test('a suggestion goes from the add button to saved in under 2 minutes (SC-006)', async ({
  page,
}) => {
  await signIn(page, 'user@poopal.test')
  await page.getByRole('link', { name: 'Map' }).click()
  await page.waitForFunction(() => window.__poopal?.map() != null, undefined, { timeout: 20_000 })
  await expect
    .poll(() =>
      page.evaluate(() => {
        const r = window.__poopal!.map()!.rendered()
        return r.clusters.length + r.toilets.length
      }),
    )
    .toBeGreaterThan(0)

  const started = Date.now()
  await page.getByTestId('add-button').click()
  const box = (await page.locator('canvas').first().boundingBox())!
  await page.mouse.click(box.x + box.width / 2 + 80, box.y + box.height / 2 - 80)
  await page.getByTestId('pin-location').click()
  await page.getByLabel('Nearby').fill('By the timing test fountain')
  await page.getByRole('button', { name: 'Add Location' }).click()
  await expect(page.locator('[data-sonner-toast]').first()).toContainText(
    /submitted for approval/i,
    {
      timeout: 20_000,
    },
  )
  const seconds = (Date.now() - started) / 1000
  console.log(`SC-006: suggestion saved after ${seconds.toFixed(1)} s`)
  expect(seconds).toBeLessThan(120)
})

test('a forgotten password is reset in under 3 minutes, not counting the wait for the email (SC-020)', async ({
  page,
}) => {
  test.setTimeout(90_000)
  const email = `timing-${crypto.randomUUID().slice(0, 8)}@poopal.test`
  const signUp = await page.request.post(`${API}/api/auth/sign-up/email`, {
    headers: { origin: 'http://localhost:1420' },
    data: {
      email,
      password: PASSWORD,
      name: 'Timing Test',
      firstName: 'Timing',
      lastName: 'Test',
      gender: 'male',
      birthdate: '1990-01-01',
      acceptTerms: true,
    },
  })
  expect(signUp.ok()).toBe(true)

  const since = Date.now() - 1000
  const started = Date.now()
  await page.goto('/#/forgot-password')
  await page.getByLabel('Email').fill(email)
  await page.getByRole('button', { name: 'Send reset link' }).click()
  await expect(page.getByTestId('reset-sent')).toBeVisible()

  // The email is outside the app's control, so the time spent waiting for it is taken off.
  const waitStart = Date.now()
  let text = ''
  for (let tries = 0; tries < 60 && !text; tries += 1) {
    const list = (await (await fetch(`${MAILPIT}/messages`)).json()) as {
      messages: { ID: string; Created: string; To: { Address: string }[] }[]
    }
    const hit = list.messages.find(
      (m) => m.To.some((t) => t.Address === email) && Date.parse(m.Created) >= since,
    )
    if (hit)
      text = ((await (await fetch(`${MAILPIT}/message/${hit.ID}`)).json()) as { Text: string }).Text
    else await new Promise((resolve) => setTimeout(resolve, 200))
  }
  expect(text, 'the reset email arrived').not.toBe('')
  const waited = Date.now() - waitStart

  await page.goto(text.match(/https?:\/\/\S+/)![0])
  await page.getByLabel('New password', { exact: true }).fill('timing-new-password-1')
  await page.getByLabel('Repeat the new password').fill('timing-new-password-1')
  await page.getByRole('button', { name: 'Change password' }).click()
  await expect(page.locator('#message')).toContainText(/changed/i)

  const seconds = (Date.now() - started - waited) / 1000
  console.log(`SC-020: password reset after ${seconds.toFixed(1)} s, not counting the email`)
  expect(seconds).toBeLessThan(180)
})
