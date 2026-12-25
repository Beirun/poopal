// The floating add button: its icons, the 5-pending limit, and the tooltip (US5 scenarios 1, 9, 12 to 15; US2 scenario 16).
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { nextTick } from 'vue'
import { useSessionStore } from '../../src/features/auth/session'
import AddLocationButton from '../../src/features/map/AddLocationButton.vue'
import { useAddFlow } from '../../src/features/map/add-flow'
import { useAddFlowRequest } from '../../src/stores/add-flow-request'

const mounted: ReturnType<typeof mount>[] = []

function setup(
  who: { role?: 'user' | 'admin' | null; pending?: number; limit?: number | null } = {},
) {
  const session = useSessionStore()
  if (who.role !== null)
    session.user = { id: 'u1', name: 'U', email: 'u@poopal.test', role: who.role ?? 'user' }
  session.suggestions = {
    pending: who.pending ?? 0,
    limit: who.limit === undefined ? 5 : who.limit,
  }
  const flow = useAddFlow()
  const wrapper = mount(AddLocationButton, { attachTo: document.body })
  mounted.push(wrapper)
  return { wrapper, session, flow }
}

const button = () =>
  document.body.querySelector<HTMLButtonElement>('button[data-testid="add-button"]')!
const tooltipText = () =>
  Array.from(document.body.querySelectorAll('[data-slot="tooltip-content"]'))
    .map((el) => el.textContent ?? '')
    .join(' ')
const tap = async () => {
  button().dispatchEvent(new Event('pointerdown', { bubbles: true }))
  button().click()
  await flushPromises()
  await nextTick()
}
const tapElsewhere = async () => {
  document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))
  document.body.click()
  await flushPromises()
  await nextTick()
}

beforeEach(() => setActivePinia(createPinia()))
afterEach(() => {
  for (const wrapper of mounted.splice(0)) wrapper.unmount()
  document.body.innerHTML = ''
})

describe('the icons (scenarios 1 and 2)', () => {
  test('starts as a toilet with a small plus, in the bottom right', () => {
    setup()
    expect(button().getAttribute('data-icon')).toBe('add')
    expect(button().getAttribute('aria-label')).toMatch(/add a toilet/i)
    expect(button().querySelector('[data-testid="icon-toilet"]')).not.toBeNull()
    expect(button().querySelector('[data-testid="icon-plus"]')).not.toBeNull()
    expect(button().className).toMatch(/fixed|absolute/)
    expect(button().className).toMatch(/right-/)
  })

  test('tapping starts the flow and the icon turns into an X (scenario 1)', async () => {
    const { flow } = setup()
    await tap()
    expect(flow.state).toBe('pinning')
    expect(button().getAttribute('data-icon')).toBe('cancel')
    expect(button().getAttribute('aria-label')).toMatch(/cancel/i)
    expect(button().querySelector('[data-testid="icon-x"]')).not.toBeNull()
    expect(button().querySelector('[data-testid="icon-plus"]')).toBeNull()
  })

  test('once a pin is placed it becomes a checkmark, and tapping that opens the form (scenario 2)', async () => {
    const { flow } = setup()
    await tap()
    flow.placePin({ lat: 14.6, lng: 121 })
    await nextTick()
    expect(button().getAttribute('data-icon')).toBe('confirm')
    expect(button().getAttribute('aria-label')).toMatch(/confirm/i)
    expect(button().querySelector('[data-testid="icon-check"]')).not.toBeNull()
    await tap()
    expect(flow.state).toBe('form')
  })

  test('the X cancels the flow and the icon goes back to the toilet (scenario 3)', async () => {
    const { flow } = setup()
    await tap()
    await tap()
    expect(flow.state).toBe('idle')
    expect(button().getAttribute('data-icon')).toBe('add')
  })

  test('is at least 44 px, so it is easy to tap', () => {
    setup()
    expect(button().className).toMatch(/size-1[2-9]|min-h-11|h-1[2-9]|touch-target/)
  })
})

describe('signed out (scenario 9)', () => {
  test('tapping asks the screen to prompt for sign-in, and the flow does not start', async () => {
    const { wrapper, flow } = setup({ role: null })
    await tap()
    expect(flow.state).toBe('idle')
    expect(wrapper.emitted('signInRequired')).toHaveLength(1)
    expect(button().getAttribute('data-icon')).toBe('add')
  })
})

describe('the limit of 5 waiting for review (scenarios 12 to 15)', () => {
  test('at the limit the button is grayed out (scenario 12)', () => {
    setup({ pending: 5 })
    expect(button().getAttribute('aria-disabled')).toBe('true')
    expect(button().className).toMatch(/opacity-/)
    expect(button().disabled).toBe(false)
  })

  test('tapping it shows a tooltip that explains the limit, and the flow does not start (scenario 13)', async () => {
    const { flow } = setup({ pending: 5 })
    expect(tooltipText()).toBe('')
    await tap()
    expect(flow.state).toBe('idle')
    expect(tooltipText()).toMatch(/5 suggestions/i)
    expect(tooltipText()).toMatch(/waiting/i)
    expect(tooltipText()).toMatch(/another once one is decided/i)
    expect(button().getAttribute('data-icon')).toBe('add')
  })

  test('the tooltip closes when the user taps elsewhere (scenario 13)', async () => {
    setup({ pending: 5 })
    await tap()
    expect(tooltipText()).not.toBe('')
    await tapElsewhere()
    expect(tooltipText()).toBe('')
  })

  test('tapping the button again closes it too, and never starts the flow', async () => {
    const { flow } = setup({ pending: 5 })
    await tap()
    await tap()
    expect(tooltipText()).toBe('')
    expect(flow.state).toBe('idle')
  })

  test('is described to screen readers without needing the tooltip', () => {
    setup({ pending: 5 })
    expect(
      button().getAttribute('aria-describedby') ?? button().getAttribute('aria-label'),
    ).toBeTruthy()
    expect(button().getAttribute('aria-label')).toMatch(/limit|waiting|unavailable/i)
  })

  test('goes back to normal as soon as the number waiting drops (scenario 14)', async () => {
    const { flow, session } = setup({ pending: 5 })
    await tap()
    session.applyQuota({ pending: 4, limit: 5 })
    await nextTick()
    // The button reacts at once. The tooltip takes a moment longer to leave the page.
    expect(button().getAttribute('aria-disabled')).toBe('false')
    expect(button().className).not.toMatch(/opacity-50/)
    await vi.waitFor(() => expect(tooltipText()).toBe(''))
    await tap()
    expect(flow.state).toBe('pinning')
  })

  test('four waiting is not the limit', async () => {
    const { flow } = setup({ pending: 4 })
    expect(button().getAttribute('aria-disabled')).toBe('false')
    await tap()
    expect(flow.state).toBe('pinning')
  })

  test('an admin is never grayed out, however many they have added (scenario 15)', async () => {
    const { flow } = setup({ role: 'admin', pending: 9, limit: null })
    expect(button().getAttribute('aria-disabled')).toBe('false')
    await tap()
    expect(flow.state).toBe('pinning')
  })

  test('an admin is not limited even if a stale limit number is still around', () => {
    setup({ role: 'admin', pending: 9, limit: 5 })
    expect(button().getAttribute('aria-disabled')).toBe('false')
  })

  test('while the flow is running the button is always usable, so the user can finish or cancel', async () => {
    const { flow, session } = setup({ pending: 4 })
    await tap()
    session.applyQuota({ pending: 5, limit: 5 })
    await nextTick()
    expect(flow.state).toBe('pinning')
    expect(button().getAttribute('aria-disabled')).toBe('false')
    await tap()
    expect(flow.state).toBe('idle')
  })
})

describe('arriving from the Unpinned Location dialog (US2 scenario 16)', () => {
  test('at the limit, the grayed-out button opens its tooltip straight away', async () => {
    useAddFlowRequest()
    setActivePinia(createPinia())
    useAddFlowRequest().block()
    setup({ pending: 5 })
    await flushPromises()
    await nextTick()
    expect(tooltipText()).toMatch(/5 suggestions/i)
    expect(useAddFlowRequest().limitBlocked).toBe(false)
  })

  test('with room to add, nothing opens by itself', async () => {
    setup({ pending: 2 })
    await flushPromises()
    expect(tooltipText()).toBe('')
  })
})
