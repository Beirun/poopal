// Every screen fits the width of the smallest supported phone with no sideways scroll, and stays usable on a
// tablet (SC-009; FR-001). Needs the services and sample data from `pnpm env:reset`.
import { expect, test, type Page } from '@playwright/test'

const PASSWORD = 'poopal-dev-1234'

async function signIn(page: Page, email: string) {
  await page.goto('/#/sign-in')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(/#\/dashboard/)
}

/** How far the page reaches past the viewport sideways, in pixels. Zero means no sideways scroll. */
const overflow = (page: Page) =>
  page.evaluate(() => {
    const view = document.documentElement
    const widest = Math.max(
      view.scrollWidth,
      document.body.scrollWidth,
      ...Array.from(document.querySelectorAll<HTMLElement>('main *'))
        .filter((el) => getComputedStyle(el).position !== 'fixed')
        .map((el) => el.getBoundingClientRect().right),
    )
    return Math.max(0, Math.ceil(widest - window.innerWidth))
  })

/** Elements whose box leaves the viewport on the right or left, which cannot be reached without scrolling. */
const offscreen = (page: Page, selector: string) =>
  page.evaluate((sel) => {
    return Array.from(document.querySelectorAll<HTMLElement>(sel))
      .filter((el) => el.getClientRects().length > 0)
      .filter((el) => {
        const r = el.getBoundingClientRect()
        return r.left < -1 || r.right > window.innerWidth + 1
      })
      .map(
        (el) => el.getAttribute('data-testid') ?? el.textContent?.trim().slice(0, 30) ?? el.tagName,
      )
  }, selector)

async function openMap(page: Page) {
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
}

type Screen = {
  name: string
  open: (page: Page) => Promise<void>
  ready: (page: Page) => Promise<void>
}

const screens: Screen[] = [
  {
    name: 'Dashboard, signed out',
    open: (p) => p.goto('/#/dashboard').then(() => undefined),
    ready: (p) => expect(p.getByTestId('count')).toBeVisible(),
  },
  {
    name: 'Dashboard, signed in',
    open: (p) => signIn(p, 'user@poopal.test'),
    ready: (p) => expect(p.getByTestId('count')).toBeVisible(),
  },
  {
    name: 'Dashboard, admin',
    open: (p) => signIn(p, 'admin@poopal.test'),
    ready: async (p) => {
      await expect(p.getByTestId('admin-dashboard')).toBeVisible()
      await expect(p.getByTestId('active-chart')).toBeVisible()
      await expect(p.getByTestId('registered-chart')).toBeVisible()
    },
  },
  {
    name: 'Map',
    open: async (p) => {
      await p.goto('/#/dashboard')
      await openMap(p)
    },
    ready: (p) => expect(p.getByTestId('search-bar')).toBeVisible(),
  },
  {
    name: 'Settings, signed out',
    open: (p) => p.goto('/#/settings').then(() => undefined),
    ready: (p) => expect(p.getByTestId('auth-row')).toBeVisible(),
  },
  {
    name: 'Settings, signed in',
    open: async (p) => {
      await signIn(p, 'user@poopal.test')
      await p.goto('/#/settings')
    },
    ready: (p) => expect(p.getByRole('button', { name: 'Logout' })).toBeVisible(),
  },
  {
    name: 'Account Settings',
    open: async (p) => {
      await signIn(p, 'user@poopal.test')
      await p.goto('/#/settings/account')
    },
    ready: (p) => expect(p.getByRole('button', { name: 'Delete account' })).toBeVisible(),
  },
  {
    name: 'Personal Info',
    open: async (p) => {
      await signIn(p, 'user@poopal.test')
      await p.goto('/#/settings/account/personal')
    },
    ready: (p) => expect(p.getByRole('radio', { name: 'Prefer not to say' })).toBeVisible(),
  },
  {
    name: 'Sign in',
    open: (p) => p.goto('/#/sign-in').then(() => undefined),
    ready: (p) => expect(p.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible(),
  },
  {
    name: 'Sign up',
    open: (p) => p.goto('/#/sign-up').then(() => undefined),
    ready: (p) => expect(p.getByRole('button', { name: 'Create account' })).toBeVisible(),
  },
  {
    name: 'Forgot password',
    open: (p) => p.goto('/#/forgot-password').then(() => undefined),
    ready: (p) => expect(p.getByRole('button', { name: 'Send reset link' })).toBeVisible(),
  },
]

type Overlay = { name: string; open: (page: Page) => Promise<void> }

const overlays: Overlay[] = [
  {
    name: 'the Log new entry drawer',
    open: async (p) => {
      await p.goto('/#/dashboard')
      await p.getByRole('button', { name: 'Log new entry' }).click()
      await expect(p.getByRole('radiogroup', { name: 'Place' })).toBeVisible()
    },
  },
  {
    name: 'the locations list',
    open: async (p) => {
      await p.goto('/#/dashboard')
      await openMap(p)
      await p.getByTestId('list-button').click()
      await expect(p.getByTestId('list-row').first()).toBeVisible()
    },
  },
  {
    name: 'a location’s details in the list',
    open: async (p) => {
      await p.goto('/#/dashboard')
      await openMap(p)
      await p.getByTestId('list-button').click()
      await p.getByTestId('row-open').first().click()
      await expect(p.getByTestId('list-details')).toBeVisible()
      // The details slide in from the right (FR-051). Measure them once they have arrived.
      await p.getByTestId('details-slide').evaluate((el) =>
        // A finished CSS animation can be cancelled as its class goes, which rejects `finished`.
        Promise.all(el.getAnimations().map((a) => a.finished.catch(() => undefined))),
      )
    },
  },
  {
    name: 'the add a toilet form',
    open: async (p) => {
      await signIn(p, 'user@poopal.test')
      await openMap(p)
      await p.getByTestId('add-button').click()
      const box = (await p.locator('canvas').first().boundingBox())!
      await p.mouse.click(box.x + box.width / 2, box.y + box.height / 2 - 60)
      await p.getByTestId('pin-location').click()
      await expect(p.getByRole('button', { name: 'Add Location' })).toBeVisible()
    },
  },
  {
    name: 'the admin review dialog',
    open: async (p) => {
      await signIn(p, 'admin@poopal.test')
      await openMap(p)
      await p.getByTestId('list-button').click()
      await p.getByTestId('approve-button').first().click()
      await expect(p.getByRole('alertdialog')).toBeVisible()
    },
  },
]

test.describe('a phone, 360 px wide (SC-009)', () => {
  test.use({ viewport: { width: 360, height: 740 } })

  for (const screen of screens) {
    test(`${screen.name} has no sideways scroll`, async ({ page }) => {
      await screen.open(page)
      await screen.ready(page)
      expect(await overflow(page)).toBe(0)
      expect(await offscreen(page, 'button, a, input, [role="tab"]')).toEqual([])
    })
  }

  for (const overlay of overlays) {
    test(`${overlay.name} fits the width`, async ({ page }) => {
      await overlay.open(page)
      expect(await overflow(page)).toBe(0)
      expect(
        await offscreen(page, '[data-slot="drawer-content"] *, [role="alertdialog"] *'),
      ).toEqual([])
    })
  }

  test('the floating tab bar stays inside the screen on every tab', async ({ page }) => {
    for (const path of ['/#/dashboard', '/#/settings']) {
      await page.goto(path)
      const bar = (await page.locator('nav[aria-label="Main"]').boundingBox())!
      expect(bar.x).toBeGreaterThanOrEqual(0)
      expect(bar.x + bar.width).toBeLessThanOrEqual(360)
    }
  })
})

test.describe('a tablet, 768 px wide (FR-001)', () => {
  test.use({ viewport: { width: 768, height: 1024 } })

  for (const screen of screens) {
    test(`${screen.name} stays usable`, async ({ page }) => {
      await screen.open(page)
      await screen.ready(page)
      expect(await overflow(page)).toBe(0)
      expect(await offscreen(page, 'button, a, input, [role="tab"]')).toEqual([])
      // The tab bar is still reachable, where the screen has one.
      const bar = page.locator('nav[aria-label="Main"]')
      if (await bar.isVisible()) {
        const box = (await bar.boundingBox())!
        expect(box.x).toBeGreaterThanOrEqual(0)
        expect(box.x + box.width).toBeLessThanOrEqual(768)
        expect(box.y + box.height).toBeLessThanOrEqual(1024)
        // It floats in the middle and does not stretch across a wide screen.
        expect(Math.abs(box.x + box.width / 2 - 384)).toBeLessThan(8)
      }
    })
  }

  test('forms are not stretched across the whole screen', async ({ page }) => {
    await page.goto('/#/sign-in')
    const input = (await page.getByLabel('Email').boundingBox())!
    expect(input.width).toBeLessThanOrEqual(420)
  })

  for (const overlay of overlays) {
    test(`${overlay.name} stays usable`, async ({ page }) => {
      await overlay.open(page)
      expect(await overflow(page)).toBe(0)
      expect(
        await offscreen(page, '[data-slot="drawer-content"] *, [role="alertdialog"] *'),
      ).toEqual([])
    })
  }
})

// On a phone the app draws under the status bar (Android forces edge to edge), and the WebView reports the
// status bar's height as `safe-area-inset-top`: 52 px on the Android 36 emulator (T156). A desktop browser
// reports 0, so this sets the same value the phone does through the app's own `--safe-top` variable.
test.describe('the status bar on a phone (T180)', () => {
  const STATUS_BAR = 52

  test("the map's list button and search bar start below it, and the search bar keeps its height", async ({
    page,
  }) => {
    await page.goto('/#/map?pos=14.5995,120.9842')
    await expect(page.getByTestId('search-bar')).toBeVisible()
    const plainHeight = (await page.getByTestId('search-bar').boundingBox())!.height

    await page.addStyleTag({ content: `:root { --safe-top: ${STATUS_BAR}px !important; }` })
    for (const id of ['list-button', 'search-bar']) {
      const box = (await page.getByTestId(id).boundingBox())!
      expect(box.y, `${id} top`).toBeGreaterThanOrEqual(STATUS_BAR)
    }
    const bar = (await page.getByTestId('search-bar').boundingBox())!
    expect(bar.height).toBe(plainHeight)
  })
})

// Signed out, Settings shows Sign in with Sign up below it, each the full width (FR-070, T191).
test('Sign in and Sign up are stacked, each the full width of the list', async ({ page }) => {
  await page.goto('/#/settings')
  const row = page.getByTestId('auth-row')
  await expect(row).toBeVisible()
  const list = (await page.getByTestId('settings-list').boundingBox())!
  const signIn = (await row.getByRole('link', { name: 'Sign in' }).boundingBox())!
  const signUp = (await row.getByRole('link', { name: 'Sign up' }).boundingBox())!
  expect(signUp.y).toBeGreaterThanOrEqual(signIn.y + signIn.height)
  for (const box of [signIn, signUp]) expect(Math.abs(box.width - list.width)).toBeLessThan(2)
})

// The period bar fits the smallest phone on one row (FR-008, T201).
test('the period bar fits one row at 360 px', async ({ page }) => {
  await page.goto('/#/dashboard')
  const bar = page.getByRole('group', { name: 'Period' })
  await expect(bar).toBeVisible()
  const tops = await bar
    .getByRole('button')
    .evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().top)))
  expect(new Set(tops).size).toBe(1)
  const box = (await bar.boundingBox())!
  expect(box.x + box.width).toBeLessThanOrEqual(360)
})
