// The floating pill tab bar (FR-002, US9 scenarios 1 and 2).
import { mount } from '@vue/test-utils'
import { describe, expect, test } from 'vitest'
import { createMemoryHistory } from 'vue-router'
import { createAppRouter } from '../../src/router'
import TabBar from '../../src/components/TabBar.vue'

async function setup(path = '/dashboard') {
  const router = createAppRouter(createMemoryHistory())
  router.push(path)
  await router.isReady()
  const wrapper = mount(TabBar, { global: { plugins: [router] } })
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
    await router.isReady()
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(router.currentRoute.value.path).toBe('/settings')
    const current = wrapper.findAll('a').filter((a) => a.attributes('aria-current') === 'page')
    expect(current.map((a) => a.text())).toEqual(['Settings'])
  })

  test('every tab is at least 44 px to tap', async () => {
    const { wrapper } = await setup()
    for (const link of wrapper.findAll('a')) expect(link.classes().join(' ')).toMatch(/min-h-11/)
  })
})
