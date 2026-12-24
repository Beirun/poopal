// @vitest-environment node
// Every screen the app links to has a route. A path with no route renders a blank page.
import { describe, expect, test } from 'vitest'
import { createMemoryHistory } from 'vue-router'
import { createAppRouter } from '../../src/router'

const router = () => createAppRouter(createMemoryHistory())

describe('routes', () => {
  test.each([
    '/dashboard',
    '/map',
    '/settings',
    '/settings/account',
    '/sign-in',
    '/sign-up',
    '/forgot-password',
  ])('%s has a screen', (path) => {
    expect(router().resolve(path).matched.length, `${path} has no route`).toBeGreaterThan(0)
  })

  test('the root goes to the Dashboard', () => {
    expect(router().resolve('/').redirectedFrom ?? router().resolve('/').fullPath).toBeTruthy()
    const r = router()
    r.push('/')
    return r.isReady().then(() => expect(r.currentRoute.value.path).toBe('/dashboard'))
  })

  test('account settings need a signed-in user, and the forgot password screen does not', () => {
    expect(router().resolve('/settings/account').meta.requiresAuth).toBe(true)
    expect(router().resolve('/forgot-password').meta.requiresAuth).toBeUndefined()
    expect(router().resolve('/forgot-password').meta.hideTabBar).toBe(true)
  })

  test('the sign-in and sign-up screens hide the tab bar, and the three tabs do not', () => {
    const hidden = (path: string) => router().resolve(path).meta.hideTabBar === true
    expect(hidden('/sign-in')).toBe(true)
    expect(hidden('/sign-up')).toBe(true)
    for (const path of ['/dashboard', '/map', '/settings']) expect(hidden(path)).toBe(false)
  })
})
