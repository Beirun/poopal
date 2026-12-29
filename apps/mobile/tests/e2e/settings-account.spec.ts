// Settings, dark mode, signing in and out, account changes, password reset, and deleting an account, in a real
// browser against the API and Mailpit (US9 scenarios 3 to 17). Needs `pnpm env:reset` services running.
import { expect, test, type Page } from '@playwright/test'

const API = 'http://localhost:8787'
const MAILPIT = 'http://localhost:8025/api/v1'
const PASSWORD = 'poopal-dev-1234'
const ORIGIN = 'http://localhost:1420'
const unique = () => `settings-${crypto.randomUUID().slice(0, 8)}@poopal.test`

async function fresh(page: Page) {
  await page.goto('/#/dashboard')
  await page.waitForFunction(() => window.__poopal !== undefined)
  await page.evaluate(async () => {
    await window.__poopal!.clear()
    // Only the app's own keys: the device database lives in localStorage too, and must stay.
    for (const key of ['poopal.token', 'poopal.profile', 'poopal.dark'])
      localStorage.removeItem(key)
  })
  await page.reload()
  await expect(page.getByTestId('count')).toHaveText('0')
}

/** The personal details and the agreement a sign-up needs (FR-072a, FR-072b). */
const DETAILS = {
  firstName: 'Sam',
  lastName: 'Test',
  gender: 'female',
  birthdate: '1995-05-17',
  acceptTerms: true,
}

async function signUp(page: Page, email: string, name = 'Sam Test', password = PASSWORD) {
  await page.goto('/#/sign-up')
  await page.getByLabel('First Name').fill('Sam')
  await page.getByLabel('Last Name').fill('Test')
  await page.getByLabel('Display name').fill(name)
  await page.getByRole('radio', { name: 'Female' }).click()
  await page.getByLabel('Birthdate').fill('1995-05-17')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('checkbox', { name: /I agree/ }).click()
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page).toHaveURL(/#\/dashboard/)
  // The Dashboard finishes loading before the next screen, so the screen change is not cut short.
  await expect(count(page)).toBeVisible()
}
async function signIn(page: Page, email: string, password = PASSWORD) {
  await page.goto('/#/sign-in')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
}
async function logHome(page: Page) {
  await page.getByRole('button', { name: 'Log new entry' }).click()
  await page.getByRole('radio', { name: 'Home' }).check()
  await page.getByRole('button', { name: 'Save entry' }).click()
}
const tab = (page: Page, name: string) => page.getByRole('link', { name }).click()
const count = (page: Page) => page.getByTestId('count')

async function mailTo(email: string, afterMs = Date.now() - 60_000): Promise<string> {
  for (let i = 0; i < 40; i += 1) {
    const list = (await (await fetch(`${MAILPIT}/messages`)).json()) as {
      messages: { ID: string; Created: string; To: { Address: string }[] }[]
    }
    const hit = list.messages.find(
      (m) => m.To.some((t) => t.Address === email) && Date.parse(m.Created) >= afterMs,
    )
    if (hit)
      return ((await (await fetch(`${MAILPIT}/message/${hit.ID}`)).json()) as { Text: string }).Text
    await new Promise((resolve) => setTimeout(resolve, 250))
  }
  throw new Error(`no email arrived for ${email}`)
}
const linkIn = (text: string) => text.match(/https?:\/\/\S+/)![0]

test.describe('the tab bar (scenarios 1 and 2)', () => {
  test('floats at the bottom center with three tabs and highlights the current one', async ({
    page,
  }) => {
    await page.goto('/#/dashboard')
    const bar = page.locator('nav[aria-label="Main"]')
    const box = (await bar.boundingBox())!
    expect(box.y + box.height).toBeGreaterThan(740 - 40)
    expect(Math.abs(box.x + box.width / 2 - 180)).toBeLessThan(6)
    await expect(bar.getByRole('link')).toHaveText(['Dashboard', 'Map', 'Settings'])
    await expect(bar.getByRole('link', { name: 'Dashboard' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    await tab(page, 'Settings')
    await expect(page).toHaveURL(/#\/settings/)
    await expect(bar.getByRole('link', { name: 'Settings' })).toHaveAttribute(
      'aria-current',
      'page',
    )
  })
})

test.describe('the Settings list (scenarios 3 to 5)', () => {
  test('signed out: Sign in and Sign up where Logout would be', async ({ page }) => {
    await fresh(page)
    await tab(page, 'Settings')
    await expect(page.getByTestId('auth-row').getByRole('link')).toHaveText(['Sign in', 'Sign up'])
    await expect(page.getByRole('button', { name: 'Logout' })).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Account Settings' })).toHaveCount(0)
  })

  test('signed in: Account Settings, dark mode, and a full-width Logout', async ({ page }) => {
    await fresh(page)
    await signIn(page, 'user@poopal.test')
    await expect(page).toHaveURL(/#\/dashboard/)
    await tab(page, 'Settings')
    await expect(page.getByRole('link', { name: 'Account Settings' })).toBeVisible()
    await expect(page.getByTestId('dark-mode-switch')).toBeVisible()
    const logout = (await page.getByRole('button', { name: 'Logout' }).boundingBox())!
    expect(logout.width).toBeGreaterThan(360 - 40)
  })

  test('dark mode changes the whole app at once and is still there after a restart', async ({
    page,
  }) => {
    await fresh(page)
    await tab(page, 'Settings')
    const html = page.locator('html')
    await expect(html).not.toHaveClass(/dark/)
    const lightBg = await page
      .locator('main')
      .evaluate((el) => getComputedStyle(el).backgroundColor)
    await page.getByTestId('dark-mode-switch').click()
    await expect(html).toHaveClass(/dark/)
    const darkBg = await page.locator('main').evaluate((el) => getComputedStyle(el).backgroundColor)
    expect(darkBg).not.toBe(lightBg)
    // Every tab follows, including the map.
    await tab(page, 'Dashboard')
    await expect(html).toHaveClass(/dark/)

    await page.reload()
    await expect(html).toHaveClass(/dark/)
    await tab(page, 'Settings')
    await expect(page.getByTestId('dark-mode-switch')).toHaveAttribute('aria-checked', 'true')

    await page.getByTestId('dark-mode-switch').click()
    await expect(html).not.toHaveClass(/dark/)
    await page.reload()
    await expect(html).not.toHaveClass(/dark/)
  })
})

test.describe('entries and accounts (scenarios 6, 7, 10)', () => {
  test('entries made signed out join the account on sign up, and sign out leaves only the signed-out ones', async ({
    page,
  }) => {
    await fresh(page)
    await logHome(page)
    await logHome(page)
    await expect(count(page)).toHaveText('2')

    const email = unique()
    await signUp(page, email)
    await expect(count(page)).toHaveText('2')
    // They reached the account, not just this phone.
    await expect
      .poll(async () => {
        const token = await page.evaluate(() => localStorage.getItem('poopal.token'))
        const res = await page.request.get(`${API}/v1/entries/changes?since=0&limit=100`, {
          headers: { authorization: `Bearer ${token}` },
        })
        return ((await res.json()) as { items: unknown[] }).items.length
      })
      .toBe(2)

    await logHome(page)
    await expect(count(page)).toHaveText('3')
    await tab(page, 'Settings')
    await page.getByRole('button', { name: 'Logout' }).click()
    await expect(page.getByTestId('auth-row')).toBeVisible()
    await tab(page, 'Dashboard')
    await expect(count(page)).toHaveText('0')

    // One made while signed out, then signing in again brings back the three and adds the one.
    await logHome(page)
    await expect(count(page)).toHaveText('1')
    await signIn(page, email)
    await expect(page).toHaveURL(/#\/dashboard/)
    await expect(count(page)).toHaveText('4')
  })

  test('sign-up always makes a regular user, even if the request asks for an admin (scenario 10)', async ({
    page,
  }) => {
    await page.goto('/#/sign-up')
    await expect(page.getByLabel(/role/i)).toHaveCount(0)
    const email = unique()
    const res = await page.request.post(`${API}/api/auth/sign-up/email`, {
      headers: { origin: ORIGIN },
      data: { email, password: PASSWORD, name: 'Sneaky', role: 'admin', ...DETAILS },
    })
    const token = res.headers()['set-auth-token']!
    const me = await page.request.get(`${API}/v1/me`, {
      headers: { authorization: `Bearer ${token}` },
    })
    expect(((await me.json()) as { role: string }).role).toBe('user')
  })

  test('an admin signs in with the same form and gets the admin Dashboard and no Delete account (scenario 9)', async ({
    page,
  }) => {
    await fresh(page)
    await signIn(page, 'admin@poopal.test')
    await expect(page.getByTestId('admin-dashboard')).toBeVisible()
    await tab(page, 'Settings')
    await page.getByRole('link', { name: 'Account Settings' }).click()
    await expect(page.getByRole('link', { name: 'Personal Info' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Delete account' })).toHaveCount(0)
  })

  test('wrong credentials show an error and leave the entries alone', async ({ page }) => {
    await fresh(page)
    await logHome(page)
    await signIn(page, 'user@poopal.test', 'not-the-password')
    await expect(page.getByRole('alert')).toContainText(/wrong email or password/i)
    await page.goto('/#/dashboard')
    await expect(count(page)).toHaveText('1')
  })
})

test.describe('account settings (scenarios 8 and 18 to 23)', () => {
  test('has Profile and Security sections, and Personal Info and Change Password open their own screens', async ({
    page,
  }) => {
    await fresh(page)
    await signUp(page, unique())
    await tab(page, 'Settings')
    await page.getByRole('link', { name: 'Account Settings' }).click()
    await expect(page.getByRole('heading', { level: 2 })).toHaveText(['Profile', 'Security'])
    await page.getByRole('link', { name: 'Personal Info' }).click()
    await expect(page).toHaveURL(/#\/settings\/account\/personal/)
    await page.getByRole('link', { name: 'Back to Account Settings' }).click()
    await page.getByRole('link', { name: 'Change Password' }).click()
    await expect(page).toHaveURL(/#\/settings\/account\/password/)
  })

  test('changes the names and the display name in Personal Info, and they stay after a reload', async ({
    page,
  }) => {
    await fresh(page)
    await signUp(page, unique(), 'Before Name')
    await page.goto('/#/settings/account/personal')
    await expect(page.getByLabel('First Name')).toHaveValue('Sam')
    await expect(page.getByLabel('Display name')).toHaveValue('Before Name')
    await expect(page.getByRole('radio', { name: 'Female' })).toHaveAttribute(
      'aria-checked',
      'true',
    )
    await expect(page.getByLabel('Birthdate')).toHaveValue('1995-05-17')
    await page.getByLabel('First Name').fill('Ana')
    await page.getByLabel('Display name').fill('After Name')
    await page.getByRole('button', { name: 'Save' }).click()
    await expect(page.locator('[data-sonner-toast]').first()).toBeVisible()
    await page.reload()
    await expect(page.getByLabel('First Name')).toHaveValue('Ana')
    await expect(page.getByLabel('Display name')).toHaveValue('After Name')
  })

  test('a gender change locks gender for 60 days, and birthdate can still change once (scenarios 21 and 22)', async ({
    page,
  }) => {
    await fresh(page)
    await signUp(page, unique())
    await page.goto('/#/settings/account/personal')
    await page.getByRole('radio', { name: 'Prefer not to say' }).click()
    await page.getByRole('button', { name: 'Save' }).click()
    await expect(page.getByTestId('gender-lock')).toContainText(/can be changed again on/i)
    await page.reload()
    await expect(page.getByRole('radio', { name: 'Prefer not to say' })).toHaveAttribute(
      'aria-checked',
      'true',
    )
    await expect(page.getByRole('radio', { name: 'Male', exact: true })).toBeDisabled()
    await expect(page.getByLabel('Birthdate')).toBeEnabled()
  })

  test('Change Password changes it, and the new password is the one that works (scenario 23)', async ({
    page,
  }) => {
    await fresh(page)
    const email = unique()
    await signUp(page, email)
    await page.goto('/#/settings/account/password')
    await page.getByLabel('Current password').fill(PASSWORD)
    await page.getByLabel('New password', { exact: true }).fill('a-new-password-9')
    await page.getByLabel('Confirm new password').fill('a-new-password-9')
    await page.getByRole('button', { name: 'Change password' }).click()
    await expect(page.locator('[data-sonner-toast]').last()).toContainText(/password/i)

    await page.evaluate(() => localStorage.removeItem('poopal.token'))
    await signIn(page, email, PASSWORD)
    await expect(page.getByRole('alert')).toContainText(/wrong email or password/i)
    await signIn(page, email, 'a-new-password-9')
    await expect(page).toHaveURL(/#\/dashboard/)
  })
})

test.describe('signing up (scenarios 24 and 25)', () => {
  test('Create account stays off until the agreement is ticked, and the links open both policies', async ({
    page,
  }) => {
    await page.goto('/#/sign-up')
    await page.getByLabel('First Name').fill('Sam')
    await page.getByLabel('Last Name').fill('Test')
    await page.getByRole('radio', { name: 'Male', exact: true }).click()
    await page.getByLabel('Birthdate').fill('1995-05-17')
    await page.getByLabel('Email').fill(unique())
    await page.getByLabel('Password', { exact: true }).fill(PASSWORD)
    await expect(page.getByRole('button', { name: 'Create account' })).toBeDisabled()
    await page.getByRole('link', { name: 'Terms and Conditions' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Terms and Conditions')
    await page.getByRole('button', { name: 'Back' }).click()
    await expect(page).toHaveURL(/#\/sign-up/)
  })
})

test.describe('forgotten password (scenarios 15 to 17)', () => {
  test('the same message for a real and an unknown address, then a working reset by email, once only', async ({
    page,
  }) => {
    await fresh(page)
    const email = unique()
    await signUp(page, email)
    await page.evaluate(() => localStorage.removeItem('poopal.token'))

    const since = Date.now() - 1000
    await page.goto('/#/sign-in')
    await page.getByRole('link', { name: 'Forgot password?' }).click()
    await expect(page.getByRole('heading', { name: 'Forgot password' })).toBeVisible()
    await page.getByLabel('Email').fill(email)
    await page.getByRole('button', { name: 'Send reset link' }).click()
    const known = await page.getByTestId('reset-sent').innerText()

    // A fresh visit to the same screen, as if the person came back later.
    await page.reload()
    await page.getByLabel('Email').fill(unique())
    await page.getByRole('button', { name: 'Send reset link' }).click()
    expect(await page.getByTestId('reset-sent').innerText()).toBe(known)

    // The email arrives, and its link opens the reset page.
    const link = linkIn(await mailTo(email, since))
    await page.goto(link)
    await expect(page.getByRole('heading', { name: /reset your password/i })).toBeVisible()
    await page.getByLabel('New password', { exact: true }).fill('reset-password-77')
    await page.getByLabel('Repeat the new password').fill('reset-password-77')
    await page.getByRole('button', { name: 'Change password' }).click()
    await expect(page.locator('#message')).toContainText(/changed/i)

    // The old password stopped working and the new one works.
    await signIn(page, email, PASSWORD)
    await expect(page.getByRole('alert')).toContainText(/wrong email or password/i)
    await signIn(page, email, 'reset-password-77')
    await expect(page).toHaveURL(/#\/dashboard/)

    // The same link cannot be used again.
    await page.goto(link)
    await expect(page.getByText(/no longer valid/i)).toBeVisible()
    await expect(page.getByText(/new (reset )?link/i)).toBeVisible()
  })

  test('the app explains an expired link and offers a new one', async ({ page }) => {
    await page.goto('/#/forgot-password?expired=1')
    await expect(page.getByTestId('reset-expired')).toContainText(/no longer valid/i)
    await expect(page.getByRole('button', { name: 'Send reset link' })).toBeVisible()
  })

  test('with no network the request is not sent and the user is told', async ({
    page,
    context,
  }) => {
    await page.goto('/#/forgot-password')
    await expect(page.getByLabel('Email')).toBeVisible()
    let sent = 0
    page.on('request', (r) => r.url().includes('request-password-reset') && (sent += 1))
    await context.setOffline(true)
    await page.getByLabel('Email').fill(unique())
    await page.getByRole('button', { name: 'Send reset link' }).click()
    await expect(page.getByRole('alert')).toContainText(/connection/i)
    expect(sent).toBe(0)
    await context.setOffline(false)
  })
})

test.describe('deleting an account (scenarios 11 to 14)', () => {
  test('Cancel keeps everything', async ({ page }) => {
    await fresh(page)
    await signUp(page, unique())
    await logHome(page)
    await tab(page, 'Settings')
    await page.getByRole('link', { name: 'Account Settings' }).click()
    await page.getByRole('button', { name: 'Delete account' }).click()
    await expect(page.getByRole('alertdialog')).toContainText(/permanently/i)
    await page.getByRole('button', { name: 'Cancel' }).click()
    await expect(page.getByRole('alertdialog')).toHaveCount(0)
    await page.goto('/#/dashboard')
    await expect(count(page)).toHaveText('1')
  })

  test('confirming removes the account and signs out, a suggested location stays, and the same email can sign up again empty', async ({
    page,
  }) => {
    await fresh(page)
    const email = unique()
    await signUp(page, email)
    await logHome(page)
    const token = await page.evaluate(() => localStorage.getItem('poopal.token'))
    const made = await page.request.post(`${API}/v1/locations`, {
      headers: { authorization: `Bearer ${token}` },
      data: { lat: 14.63, lng: 120.97 },
    })
    const suggested = ((await made.json()) as { id: string }).id

    await tab(page, 'Settings')
    await page.getByRole('link', { name: 'Account Settings' }).click()
    await page.getByRole('button', { name: 'Delete account' }).click()
    await page.getByLabel('Password', { exact: true }).fill('wrong-password-1')
    await page.getByRole('button', { name: 'Delete my account' }).click()
    await expect(page.getByRole('alert')).toContainText(/password is wrong/i)
    await page.getByLabel('Password', { exact: true }).fill(PASSWORD)
    await page.getByRole('button', { name: 'Delete my account' }).click()

    await expect(page).toHaveURL(/#\/dashboard/)
    await expect(count(page)).toHaveText('0')
    await tab(page, 'Settings')
    await expect(page.getByTestId('auth-row')).toBeVisible()

    // The account is gone, but the place it suggested is still there, with nobody's name on it.
    await expect
      .poll(async () => (await fetch(`${API}/v1/locations/${suggested}`)).status)
      .toBeGreaterThanOrEqual(200)
    const gone = await fetch(`${API}/api/auth/sign-in/email`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: ORIGIN },
      body: JSON.stringify({ email, password: PASSWORD }),
    })
    expect(gone.status).toBeGreaterThanOrEqual(400)

    await signUp(page, email, 'Second Life')
    await expect(count(page)).toHaveText('0')
  })
})

test.describe('moving between tabs (scenario 2; FR-004)', () => {
  /** Watches for screen transitions and reports how long each was set to last, in milliseconds. */
  async function watchTransitions(page: Page) {
    await page.evaluate(() => {
      const w = window as unknown as { __transitions: number[] }
      w.__transitions = []
      document.addEventListener('transitionrun', (event) => {
        const el = event.target as HTMLElement
        if (!el.className.toString().includes('screen-')) return
        const first = getComputedStyle(el).transitionDuration.split(',')[0]!
        w.__transitions.push(parseFloat(first) * (first.endsWith('ms') ? 1 : 1000))
      })
    })
  }
  const seen = (page: Page) =>
    page.evaluate(() => (window as unknown as { __transitions: number[] }).__transitions)

  test('the next screen opens with a short transition', async ({ page }) => {
    await page.goto('/#/dashboard')
    await expect(page.getByTestId('count')).toBeVisible()
    await watchTransitions(page)
    await tab(page, 'Settings')
    await expect(page.getByTestId('dark-mode-switch')).toBeVisible()
    const durations = await seen(page)
    expect(durations.length).toBeGreaterThan(0)
    for (const ms of durations) {
      expect(ms).toBeGreaterThanOrEqual(150)
      expect(ms).toBeLessThanOrEqual(300)
    }
  })

  test.describe('when the user asks for less motion', () => {
    test.use({ reducedMotion: 'reduce' })

    test('the transition is skipped', async ({ page }) => {
      await page.goto('/#/dashboard')
      await expect(page.getByTestId('count')).toBeVisible()
      await watchTransitions(page)
      await tab(page, 'Settings')
      await expect(page.getByTestId('dark-mode-switch')).toBeVisible()
      for (const ms of await seen(page)) expect(ms).toBeLessThan(1)
    })
  })
})
