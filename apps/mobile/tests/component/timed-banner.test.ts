// A banner floats at the top, closes by itself after 5 seconds, and shows a countdown bar (FR-004a, FR-004b).
import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { nextTick } from 'vue'
import TimedBanner from '../../src/components/TimedBanner.vue'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

const mountBanner = (props: Record<string, unknown> = {}) =>
  mount(TimedBanner, {
    props: { open: true, ...props },
    slots: { default: '<span>Sign in to add a toilet.</span>' },
  })

describe('TimedBanner', () => {
  test('shows its message as an alert, with a countdown bar that empties over 5 seconds', () => {
    const wrapper = mountBanner()
    expect(wrapper.get('[role="alert"]').text()).toContain('Sign in to add a toilet.')
    const bar = wrapper.get('[data-testid="banner-countdown"]')
    expect(bar.attributes('style')).toMatch(/animation-duration:\s*5000ms/)
  })

  test('closes by itself after 5 seconds, not before', async () => {
    const wrapper = mountBanner()
    vi.advanceTimersByTime(4900)
    expect(wrapper.emitted('close')).toBeUndefined()
    vi.advanceTimersByTime(200)
    expect(wrapper.emitted('close')).toHaveLength(1)
  })

  test('the user can close it sooner', async () => {
    const wrapper = mountBanner()
    await wrapper.get('button[aria-label="Close"]').trigger('click')
    expect(wrapper.emitted('close')).toHaveLength(1)
  })

  test('showing it again starts a fresh 5 seconds', async () => {
    const wrapper = mountBanner()
    vi.advanceTimersByTime(4000)
    await wrapper.setProps({ showKey: 2 })
    await nextTick()
    vi.advanceTimersByTime(4000)
    expect(wrapper.emitted('close')).toBeUndefined()
    vi.advanceTimersByTime(1100)
    expect(wrapper.emitted('close')).toHaveLength(1)
  })

  test('renders nothing and keeps no timer while closed', () => {
    const wrapper = mountBanner({ open: false })
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    vi.advanceTimersByTime(6000)
    expect(wrapper.emitted('close')).toBeUndefined()
  })
})
