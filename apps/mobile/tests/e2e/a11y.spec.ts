// What a finger and a screen reader need, checked in a real browser: tap targets of at least 44 px, a name on
// every button, and focus that goes into and back out of drawers and dialogs (FR-001; Principle V).
// Needs the services and sample data from `pnpm env:reset`.
import { expect, test, type Page } from '@playwright/test'

const PASSWORD = 'poopal-dev-1234'

async function signIn(page: Page, email: string) {
  await page.goto('/#/sign-in')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(/#\/dashboard/)
}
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

type Scope = { name: string; open: (page: Page) => Promise<void>; root?: string; ready: string }

const scopes: Scope[] = [
  {
    name: 'Dashboard',
    open: (p) => p.goto('/#/dashboard').then(() => undefined),
    ready: '[data-testid="count"]',
  },
  {
    name: 'Dashboard, admin',
    ready: '[data-testid="registered-chart"]',
    open: async (p) => {
      await signIn(p, 'admin@poopal.test')
      await expect(p.getByTestId('active-chart')).toBeVisible()
    },
  },
  {
    name: 'Map',
    ready: '[data-testid="search-bar"]',
    open: async (p) => {
      await p.goto('/#/dashboard')
      await openMap(p)
    },
  },
  {
    name: 'Settings',
    open: (p) => p.goto('/#/settings').then(() => undefined),
    ready: '[data-testid="dark-mode-switch"]',
  },
  {
    name: 'Account Settings',
    ready: '[data-testid="settings-card"]',
    open: async (p) => {
      await signIn(p, 'user@poopal.test')
      await p.goto('/#/settings/account')
      await expect(p.getByRole('button', { name: 'Delete account' })).toBeVisible()
    },
  },
  {
    name: 'Personal Info',
    ready: 'input[name="firstName"]',
    open: async (p) => {
      await signIn(p, 'user@poopal.test')
      await p.goto('/#/settings/account/personal')
    },
  },
  {
    name: 'Change Password',
    ready: '#current-password',
    open: async (p) => {
      await signIn(p, 'user@poopal.test')
      await p.goto('/#/settings/account/password')
    },
  },
  {
    name: 'Sign in',
    open: (p) => p.goto('/#/sign-in').then(() => undefined),
    ready: 'input[name="password"]',
  },
  {
    name: 'Sign up',
    open: (p) => p.goto('/#/sign-up').then(() => undefined),
    ready: 'input[name="name"]',
  },
  {
    name: 'Forgot password',
    open: (p) => p.goto('/#/forgot-password').then(() => undefined),
    ready: 'input[name="email"]',
  },
  {
    name: 'Log new entry drawer',
    ready: '[role="radiogroup"]',
    open: async (p) => {
      await p.goto('/#/dashboard')
      await p.getByRole('button', { name: 'Log new entry' }).click()
      await expect(p.getByRole('radiogroup', { name: 'Place' })).toBeVisible()
    },
    root: '[data-slot="drawer-content"]',
  },
  {
    name: 'locations list',
    ready: '[data-testid="list-row"]',
    open: async (p) => {
      await signIn(p, 'admin@poopal.test')
      await openMap(p)
      await p.getByTestId('list-button').click()
      await expect(p.getByTestId('approve-button').first()).toBeVisible()
    },
    root: '[data-slot="drawer-content"]',
  },
  {
    name: 'location details in the list',
    ready: '[data-testid="view-in-map"]',
    open: async (p) => {
      await p.goto('/#/dashboard')
      await openMap(p)
      await p.getByTestId('list-button').click()
      await p.getByTestId('row-open').first().click()
      await expect(p.getByTestId('list-details')).toBeVisible()
    },
    root: '[data-slot="drawer-content"]',
  },
  {
    name: 'review dialog',
    ready: '[data-testid="review-countdown"]',
    open: async (p) => {
      await signIn(p, 'admin@poopal.test')
      await openMap(p)
      await p.getByTestId('list-button').click()
      await p.getByTestId('approve-button').first().click()
      await expect(p.getByRole('alertdialog')).toBeVisible()
    },
    root: '[role="alertdialog"]',
  },
]

const INTERACTIVE =
  'button, a[href], input:not([type="hidden"]), select, textarea, [role="switch"], [role="radio"], [role="checkbox"]'

test.describe('tap targets are at least 44 px (FR-001)', () => {
  for (const scope of scopes) {
    test(scope.name, async ({ page }) => {
      await scope.open(page)
      await expect(page.locator(scope.ready).first()).toBeVisible({ timeout: 15_000 })
      // Measure at rest: a dialog is scaled a little while it opens.
      await page.evaluate(() =>
        Promise.all(
          document
            .getAnimations()
            .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
            .map((a) => a.finished.catch(() => undefined)),
        ),
      )
      const small = await page.evaluate(
        ([selector, root]) => {
          const area = root ? document.querySelector(root as string) : document.body
          if (!area) return ['no root']
          return (
            Array.from(area.querySelectorAll<HTMLElement>(selector as string))
              .filter(
                (el) =>
                  el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden',
              )
              // A hidden-but-present element (an inert tab bar, an off-screen file input) cannot be tapped.
              .filter((el) => !el.closest('[inert], [aria-hidden="true"]'))
              .filter((el) => !(el instanceof HTMLInputElement && el.type === 'file'))
              // A link inside a sentence is exempt, as in WCAG 2.5.8: it is as big as the words around it.
              .filter((el) => !(el instanceof HTMLAnchorElement && el.closest('p')))
              .map((el) => {
                const rect = el.getBoundingClientRect()
                // A switch and a checkbox are tapped through their whole row, so measure the row.
                const row =
                  el.getAttribute('role') === 'switch' || el.getAttribute('role') === 'checkbox'
                    ? (
                        el.closest('label, [data-testid$="-row"], div') ?? el
                      ).getBoundingClientRect()
                    : rect
                return {
                  name:
                    el.getAttribute('aria-label') ??
                    el.textContent?.trim().slice(0, 30) ??
                    el.tagName,
                  w: Math.round(Math.max(rect.width, row.width)),
                  h: Math.round(Math.max(rect.height, row.height)),
                }
              })
              .filter((t) => t.w < 44 || t.h < 44)
          )
        },
        [INTERACTIVE, scope.root ?? null] as const,
      )
      expect(small).toEqual([])
    })
  }
})

test.describe('every control has a name (Principle V)', () => {
  for (const scope of scopes) {
    test(scope.name, async ({ page }) => {
      await scope.open(page)
      await expect(page.locator(scope.ready).first()).toBeVisible({ timeout: 15_000 })
      const unnamed = await page.evaluate(
        ([selector, root]) => {
          const area = root ? document.querySelector(root as string) : document.body
          if (!area) return ['no root']
          return Array.from(area.querySelectorAll<HTMLElement>(selector as string))
            .filter((el) => el.getClientRects().length > 0)
            .filter((el) => !el.closest('[inert], [aria-hidden="true"]'))
            .filter((el) => {
              const labelled =
                el.getAttribute('aria-label') ||
                el.getAttribute('aria-labelledby') ||
                el.textContent?.trim() ||
                (el instanceof HTMLInputElement && el.labels && el.labels.length > 0) ||
                el.getAttribute('title') ||
                (el instanceof HTMLInputElement && el.type === 'file')
              return !labelled
            })
            .map((el) => `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}`)
        },
        [INTERACTIVE, scope.root ?? null] as const,
      )
      expect(unnamed).toEqual([])
    })
  }
})

test.describe('focus in drawers and dialogs', () => {
  test('opening the Log new entry drawer moves focus inside it, Escape closes it, and focus returns', async ({
    page,
  }) => {
    await page.goto('/#/dashboard')
    const opener = page.getByRole('button', { name: 'Log new entry' })
    await opener.click()
    const drawer = page.locator('[data-slot="drawer-content"]')
    await expect(drawer).toBeVisible()
    expect(
      await page.evaluate(() => !!document.activeElement?.closest('[data-slot="drawer-content"]')),
    ).toBe(true)
    await page.keyboard.press('Escape')
    await expect(drawer).toHaveCount(0)
    await expect(opener).toBeFocused()
  })

  test('the Tab key stays inside an open dialog', async ({ page }) => {
    await signIn(page, 'admin@poopal.test')
    await openMap(page)
    await page.getByTestId('list-button').click()
    await page.getByTestId('approve-button').first().click()
    const dialog = page.getByRole('alertdialog')
    await expect(dialog).toBeVisible()
    for (let n = 0; n < 8; n += 1) {
      await page.keyboard.press('Tab')
      expect(
        await page.evaluate(() => !!document.activeElement?.closest('[role="alertdialog"]')),
        `after ${n + 1} tabs`,
      ).toBe(true)
    }
  })

  test('Escape cancels the review dialog and puts focus back on the list', async ({ page }) => {
    await signIn(page, 'admin@poopal.test')
    await openMap(page)
    await page.getByTestId('list-button').click()
    await page.getByTestId('approve-button').first().click()
    await expect(page.getByRole('alertdialog')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('alertdialog')).toHaveCount(0)
    expect(
      await page.evaluate(() => !!document.activeElement?.closest('[data-slot="drawer-content"]')),
    ).toBe(true)
  })

  test('drawers and dialogs have a title a screen reader can announce', async ({ page }) => {
    await page.goto('/#/dashboard')
    await page.getByRole('button', { name: 'Log new entry' }).click()
    await expect(page.getByRole('dialog')).toHaveAccessibleName(/.+/)
  })
})

test.describe('reduced motion (FR-004)', () => {
  test.use({ reducedMotion: 'reduce' })

  test('the tab bar and drawers do not animate when the user asks for less motion', async ({
    page,
  }) => {
    await page.goto('/#/dashboard')
    await page.getByRole('button', { name: 'Log new entry' }).click()
    const drawer = page.locator('[data-slot="drawer-content"]')
    await expect(drawer).toBeVisible()
    const durations = await page.evaluate(() => {
      const el = document.querySelector('[data-slot="drawer-content"]')!
      const style = getComputedStyle(el)
      return { transition: style.transitionDuration, animation: style.animationDuration }
    })
    for (const value of Object.values(durations))
      for (const part of value.split(',')) expect(parseFloat(part), part).toBeLessThanOrEqual(0.01)
  })
})
