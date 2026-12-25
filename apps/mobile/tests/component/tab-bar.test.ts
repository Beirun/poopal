// The floating pill tab bar (FR-002, US9 scenarios 1 and 2).
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { useChrome } from '../../src/stores/chrome'
import { createMemoryHistory } from 'vue-router'
import { createAppRouter } from '../../src/router'
import TabBar from '../../src/components/TabBar.vue'

async function setup(path = '/dashboard') {
  const router = createAppRouter(createMemoryHistory())
  router.push(path)
  await router.isReady()
  const wrapper = mount(TabBar, { global: { plugins: [router, createPinia()] } })
  return { router, wrapper }
}

describe('TabBar', () => {
  test('has three tabs: Dashboard, Map, Settings', async () => {
    const { wrapper } = await setup()
    const labels = wrapper.findAll('a').map((a) => a.text())
    expect(labels).toEqual(['Dashboard', 'Map', 'Settings'])
  })

  test('is a floating pill at the bottom center', async () => {
    const { wrapper } = await setup()
    const nav = wrapper.get('nav')
    expect(nav.attributes('aria-label')).toBe('Main')
    expect(nav.classes()).toEqual(expect.arrayContaining(['fixed', 'rounded-full']))
    expect(nav.classes().join(' ')).toMatch(/left-1\/2|inset-x-0/)
  })

  test('highlights the current tab', async () => {
    const { wrapper } = await setup('/map')
    const current = wrapper.findAll('a').filter((a) => a.attributes('aria-current') === 'page')
    expect(current.map((a) => a.text())).toEqual(['Map'])
  })

  test('tapping another tab opens its screen and moves the highlight', async () => {
    const { wrapper, router } = await setup('/dashboard')
    await wrapper.findAll('a')[2]!.trigger('click')
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/settings'), {
      timeout: 5000,
    })
    const current = wrapper.findAll('a').filter((a) => a.attributes('aria-current') === 'page')
    expect(current.map((a) => a.text())).toEqual(['Settings'])
  })

  test('every tab is at least 44 px to tap', async () => {
    const { wrapper } = await setup()
    for (const link of wrapper.findAll('a')) expect(link.classes().join(' ')).toMatch(/min-h-11/)
  })
})

describe('hiding (FR-040)', () => {
  beforeEach(() => setActivePinia(createPinia()))

  test('slides out of view and cannot be tapped while something asks it to hide', async () => {
    const router = createAppRouter(createMemoryHistory())
    router.push('/map')
    await router.isReady()
    const pinia = createPinia()
    setActivePinia(pinia)
    const wrapper = mount(TabBar, { global: { plugins: [router, pinia] } })
    const nav = wrapper.get('nav')
    expect(nav.attributes('data-hidden')).toBe('false')
    useChrome().hideTabBar('add-flow')
    await vi.waitFor(() => expect(nav.attributes('data-hidden')).toBe('true'))
    expect(nav.attributes('aria-hidden')).toBe('true')
    expect(nav.classes().join(' ')).toMatch(/pointer-events-none/)
    useChrome().showTabBar('add-flow')
    await vi.waitFor(() => expect(nav.attributes('data-hidden')).toBe('false'))
    expect(nav.attributes('aria-hidden')).toBeUndefined()
  })
})
