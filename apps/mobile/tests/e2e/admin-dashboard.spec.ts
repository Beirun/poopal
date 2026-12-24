// The admin Dashboard against the real API and the demo usage data (US8 scenarios 1 to 11; SC-014, SC-015).
// Needs the services and sample data from `pnpm env:reset`.
import { expect, test, type Page } from '@playwright/test'

const API = 'http://localhost:8787'
const ORIGIN = 'http://localhost:1420'
const PASSWORD = 'poopal-dev-1234'
const ADMIN = 'admin@poopal.test'
const USER = 'user@poopal.test'

test.beforeEach(async ({ request }) => {
  expect((await request.post(`${API}/dev/reset-suggestions`)).ok()).toBe(true)
})

async function token(email: string) {
  const res = await fetch(`${API}/api/auth/sign-in/email`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: ORIGIN },
    body: JSON.stringify({ email, password: PASSWORD }),
  })
  return res.headers.get('set-auth-token')!
}
const api = async <T>(email: string, path: string) =>
  (await (
    await fetch(`${API}${path}`, { headers: { authorization: `Bearer ${await token(email)}` } })
  ).json()) as T

type Series = { points: { period: string; value: number }[] }
type Summary = {
  activeUsersToday: number
  newUsersToday: number
  totalLocations: number
  pendingLocations: number
}

async function signIn(page: Page, email: string) {
  await page.goto('/#/sign-in')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(/#\/dashboard/)
}

const stat = (page: Page, id: string) => page.getByTestId(`stat-${id}`)
const number = async (page: Page, id: string) =>
  Number((await stat(page, id).getByTestId('stat-value').textContent())!.replace(/,/g, ''))
const chartData = (page: Page, id: string) =>
  page.getByTestId(id).evaluate((el) => JSON.parse(el.getAttribute('data-series')!))

test.describe('what an admin sees (scenarios 1 and 2)', () => {
  test('the analytics, and none of the personal tracker', async ({ page }) => {
    await signIn(page, ADMIN)
    await expect(page.getByTestId('admin-dashboard')).toBeVisible()
    await expect(page.getByText(/Users active today/)).toBeVisible()
    for (const gone of ['count', 'history-row', 'calendar-heading', 'chart'])
      await expect(page.getByTestId(gone)).toHaveCount(0)
    await expect(page.getByRole('button', { name: /log new entry|poop/i })).toHaveCount(0)
  })

  test('four counts are visible, and every one equals what the API computes from its records (SC-014)', async ({
    page,
  }) => {
    await signIn(page, ADMIN)
    await expect(stat(page, 'active-today')).toBeVisible()
    const truth = await api<Summary>(ADMIN, '/v1/admin/analytics/summary')
    expect(await number(page, 'active-today')).toBe(truth.activeUsersToday)
    expect(await number(page, 'new-today')).toBe(truth.newUsersToday)
    expect(await number(page, 'total-locations')).toBe(truth.totalLocations)
    expect(await number(page, 'pending-locations')).toBe(truth.pendingLocations)
    // The seeded locations: eight approved and seven waiting.
    expect(truth.totalLocations).toBeGreaterThanOrEqual(8)
    expect(truth.pendingLocations).toBeGreaterThanOrEqual(7)
  })

  test('the figures are all on screen within 3 seconds of opening (SC-015)', async ({ page }) => {
    await signIn(page, ADMIN)
    await page.goto('/#/settings')
    const started = Date.now()
    await page.getByRole('link', { name: 'Dashboard' }).click()
    await expect(stat(page, 'pending-locations').getByTestId('stat-value')).toBeVisible()
    await expect(page.getByTestId('registered-chart')).toBeVisible()
    await expect(page.getByTestId('active-chart')).toBeVisible()
    expect(Date.now() - started).toBeLessThan(3000)
  })

  test('shows only totals and counts, never a person', async ({ page }) => {
    await signIn(page, ADMIN)
    await expect(page.getByTestId('admin-dashboard')).toBeVisible()
    await expect(stat(page, 'active-today').getByTestId('stat-value')).toBeVisible()
    const body = await page.getByTestId('admin-dashboard').innerText()
    expect(body).not.toMatch(/@poopal\.test|Demo User|Test User/)
    const markup = await page.getByTestId('admin-dashboard').innerHTML()
    expect(markup).not.toMatch(/demo-user-|@poopal\.test/)
  })
})

test.describe('the charts (scenarios 5 to 7)', () => {
  test('registered users is a line chart of the running total that matches the records, for each view', async ({
    page,
  }) => {
    await signIn(page, ADMIN)
    await expect(page.getByTestId('registered-chart')).toBeVisible()
    await expect(page.getByTestId('registered-x-label')).toHaveText('Date')
    await expect(page.getByTestId('registered-y-label')).toHaveText('Registered users')
    for (const [label, granularity, length] of [
      ['Per day', 'day', 30],
      ['Per month', 'month', 12],
      ['Per year', 'year', 0],
    ] as const) {
      await page.getByTestId('registered-views').getByRole('button', { name: label }).click()
      const truth = await api<Series>(
        ADMIN,
        `/v1/admin/analytics/registered-users?granularity=${granularity}`,
      )
      await expect.poll(() => chartData(page, 'registered-chart')).toEqual(truth.points)
      if (length) expect(truth.points).toHaveLength(length)
      const values = truth.points.map((p) => p.value)
      expect(values).toEqual([...values].sort((a, b) => a - b))
    }
  })

  test('active users is a bar chart with one bar per day, month, or year, matching the records', async ({
    page,
  }) => {
    await signIn(page, ADMIN)
    await expect(page.getByTestId('active-chart')).toBeVisible()
    await expect(page.getByTestId('active-y-label')).toHaveText('Active users')
    for (const [label, granularity] of [
      ['Per day', 'day'],
      ['Per month', 'month'],
      ['Per year', 'year'],
    ] as const) {
      await page.getByTestId('active-views').getByRole('button', { name: label }).click()
      const truth = await api<Series>(
        ADMIN,
        `/v1/admin/analytics/active-users?granularity=${granularity}`,
      )
      await expect.poll(() => chartData(page, 'active-chart')).toEqual(truth.points)
    }
  })

  test('bars really are drawn, and a quiet period has zero height, not a gap', async ({ page }) => {
    await signIn(page, ADMIN)
    const chart = page.getByTestId('active-chart')
    await expect(chart).toBeVisible()
    const points = (await chartData(page, 'active-chart')) as { value: number }[]
    expect(points).toHaveLength(30)
    expect(points.every((p) => Number.isInteger(p.value) && p.value >= 0)).toBe(true)
    // The demo data has busy days, so some bars have height.
    await expect.poll(() => chart.locator('svg rect, svg path').count()).toBeGreaterThan(5)
  })
})

test.describe('keeping up (scenario 8)', () => {
  test('a new suggestion raises the suggested count, and an approval moves it to the total, within a minute', async ({
    page,
    request,
  }) => {
    test.setTimeout(150_000)
    await signIn(page, ADMIN)
    // Wait for a real figure: until the first answer arrives the card shows a dash.
    await expect(stat(page, 'pending-locations').getByTestId('stat-value')).toHaveText(/\d/)
    const pending = await number(page, 'pending-locations')
    const total = await number(page, 'total-locations')

    const maker = await token(USER)
    const made = await request.post(`${API}/v1/locations`, {
      headers: { authorization: `Bearer ${maker}` },
      data: { lat: 14.61, lng: 120.99 },
    })
    expect(made.ok()).toBe(true)
    const created = (await made.json()) as { id: string }
    // The live stream usually brings it in seconds. If the stream was not connected yet, the 30 second refresh
    // still has it on screen well within the minute the spec allows (FR-068).
    await expect
      .poll(() => number(page, 'pending-locations'), { timeout: 55_000 })
      .toBe(pending + 1)

    const adminToken = await token(ADMIN)
    const decided = await request.post(`${API}/v1/locations/${created.id}/decision`, {
      headers: { authorization: `Bearer ${adminToken}` },
      data: { decision: 'approve' },
    })
    expect(decided.ok()).toBe(true)
    await expect.poll(() => number(page, 'pending-locations'), { timeout: 55_000 }).toBe(pending)
    await expect.poll(() => number(page, 'total-locations'), { timeout: 55_000 }).toBe(total + 1)
  })

  test('signing in sends one ping for today, and opening the app again the same day sends none', async ({
    browser,
    baseURL,
  }) => {
    const visitor = await browser.newContext({ baseURL })
    const other = await visitor.newPage()
    const pings: string[] = []
    other.on('request', (r) => {
      if (r.method() === 'POST' && r.url().endsWith('/v1/activity'))
        pings.push((r.postDataJSON() as { occurredAt: string }).occurredAt)
    })
    await signIn(other, 'user2@poopal.test')
    await expect.poll(() => pings.length, { timeout: 55_000 }).toBe(1)
    expect(pings[0]!.slice(0, 10)).toBe(new Date().toISOString().slice(0, 10))
    // Only a time is sent. Nothing about the person or what they did.
    expect(JSON.stringify(pings)).not.toMatch(/user2|@/)

    await other.reload()
    await other.waitForTimeout(2500)
    expect(pings).toHaveLength(1)

    // The record exists for today, so the admin's chart has a bar for today.
    const series = await api<Series>(ADMIN, '/v1/admin/analytics/active-users?granularity=day')
    expect(series.points.at(-1)!.period).toBe(new Date().toISOString().slice(0, 10))
    expect(series.points.at(-1)!.value).toBeGreaterThan(0)
    await visitor.close()
  })
})

test.describe('who sees it (scenario 11)', () => {
  test('a regular user gets their own tracker and never the analytics', async ({ page }) => {
    await signIn(page, USER)
    await expect(page.getByTestId('admin-dashboard')).toHaveCount(0)
    await expect(page.getByText(/Users active today/)).toHaveCount(0)
    await expect(page.getByTestId('count')).toBeVisible()
  })

  test('someone who is not signed in gets the tracker too', async ({ page }) => {
    await page.goto('/#/dashboard')
    await expect(page.getByTestId('count')).toBeVisible()
    await expect(page.getByTestId('admin-dashboard')).toHaveCount(0)
  })

  test('the API refuses the analytics to a regular user, so hiding the screen is not the only guard', async () => {
    const res = await fetch(`${API}/v1/admin/analytics/summary`, {
      headers: { authorization: `Bearer ${await token(USER)}` },
    })
    expect(res.status).toBe(403)
    expect((await fetch(`${API}/v1/admin/analytics/summary`)).status).toBe(401)
  })
})
