// The confirmation dialog with a 10 second countdown (US7 scenarios 4 to 8; FR-054, FR-055, FR-058; SC-013).
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import ReviewDialog from '../../src/features/map/ReviewDialog.vue'
import { fixedClock, type FixedClock } from '../../src/lib/clock'

const mounted: ReturnType<typeof mount>[] = []
const one = (selector: string) => document.body.querySelector<HTMLElement>(selector)
const button = (name: string) =>
  Array.from(document.body.querySelectorAll('button')).find((b) => b.textContent?.trim() === name)!

let clock: FixedClock
/** Moves both the clock the dialog reads and the timers that make it look again. */
const pass = async (ms: number) => {
  clock.advance(ms)
  await vi.advanceTimersByTimeAsync(ms)
  await flushPromises()
}

async function open(props: Record<string, unknown> = {}) {
  const wrapper = mount(ReviewDialog, {
    props: {
      open: true,
      action: 'approve',
      name: 'City Mall, Ground Floor',
      busy: false,
      clock,
      ...props,
    },
    attachTo: document.body,
  })
  mounted.push(wrapper)
  await flushPromises()
  return wrapper
}

const remaining = () =>
  Number(one('[data-testid="review-countdown"]')!.getAttribute('aria-valuenow'))

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] })
  clock = fixedClock(new Date('2026-12-24T10:00:00Z'))
})
afterEach(() => {
  for (const wrapper of mounted.splice(0)) wrapper.unmount()
  document.body.innerHTML = ''
  vi.useRealTimers()
})

describe('what it says (scenarios 4 and 5)', () => {
  test('names the location and says it will be approved', async () => {
    await open()
    const text = one('[role="alertdialog"]')!.textContent!
    expect(text).toContain('City Mall, Ground Floor')
    expect(text).toMatch(/will be approved/i)
    expect(text).not.toMatch(/disapproved/i)
  })

  test('names the location and says it will be disapproved', async () => {
    await open({ action: 'disapprove' })
    expect(one('[role="alertdialog"]')!.textContent).toMatch(/will be disapproved/i)
  })

  test('has Proceed, Cancel, and a progress bar that starts full', async () => {
    await open()
    expect(button('Proceed')).toBeTruthy()
    expect(button('Cancel')).toBeTruthy()
    expect(remaining()).toBe(100)
    expect(one('[data-testid="review-seconds"]')!.textContent).toMatch(/10/)
  })

  test('is not there while closed', async () => {
    await open({ open: false })
    expect(one('[role="alertdialog"]')).toBeNull()
  })
})

describe('the countdown (scenarios 6 to 8; FR-055)', () => {
  test('counts down from 10 seconds, by the clock', async () => {
    await open()
    await pass(5000)
    expect(remaining()).toBeCloseTo(50, -1)
    expect(one('[data-testid="review-seconds"]')!.textContent).toMatch(/5/)
    await pass(4000)
    expect(remaining()).toBeCloseTo(10, -1)
  })

  test('at zero it closes by itself and tells the screen the action was cancelled', async () => {
    const wrapper = await open()
    await pass(9900)
    expect(wrapper.emitted('expire')).toBeUndefined()
    await pass(200)
    expect(wrapper.emitted('expire')).toHaveLength(1)
    expect(wrapper.emitted('update:open')?.at(-1)).toEqual([false])
    expect(wrapper.emitted('proceed')).toBeUndefined()
  })

  test('Proceed applies the decision, once, and the countdown stops', async () => {
    const wrapper = await open()
    await pass(3000)
    button('Proceed').click()
    await flushPromises()
    expect(wrapper.emitted('proceed')).toHaveLength(1)
    await pass(20_000)
    expect(wrapper.emitted('expire')).toBeUndefined()
  })

  test('Cancel changes nothing and the countdown stops', async () => {
    const wrapper = await open()
    button('Cancel').click()
    await flushPromises()
    expect(wrapper.emitted('cancel')).toHaveLength(1)
    expect(wrapper.emitted('proceed')).toBeUndefined()
    await pass(20_000)
    expect(wrapper.emitted('expire')).toBeUndefined()
  })

  test('opening it again starts a fresh 10 seconds', async () => {
    const wrapper = await open()
    await pass(8000)
    await wrapper.setProps({ open: false })
    await pass(5000)
    await wrapper.setProps({ open: true })
    await flushPromises()
    expect(remaining()).toBe(100)
    await pass(8000)
    expect(wrapper.emitted('expire')).toBeUndefined()
  })

  test('a phone that slept through the countdown closes it the moment the app is back', async () => {
    const wrapper = await open()
    // Timers do not run while the app is in the background, but time still passes.
    clock.advance(11_000)
    document.dispatchEvent(new Event('visibilitychange'))
    await flushPromises()
    expect(wrapper.emitted('expire')).toHaveLength(1)
    expect(wrapper.emitted('proceed')).toBeUndefined()
  })

  test('a Proceed tapped after the time is up is not applied', async () => {
    const wrapper = await open()
    clock.advance(11_000)
    button('Proceed').click()
    await flushPromises()
    expect(wrapper.emitted('proceed')).toBeUndefined()
    expect(wrapper.emitted('expire')).toHaveLength(1)
  })
})

describe('other ways out', () => {
  test('the Escape key cancels, and does not apply anything', async () => {
    const wrapper = await open()
    document.body
      .querySelector('[role="alertdialog"]')!
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await flushPromises()
    expect(wrapper.emitted('cancel')).toHaveLength(1)
    expect(wrapper.emitted('proceed')).toBeUndefined()
  })

  test('while a decision is being sent, both buttons are off so it cannot be sent twice', async () => {
    await open({ busy: true })
    expect((button('Proceed') as HTMLButtonElement).disabled).toBe(true)
    expect((button('Cancel') as HTMLButtonElement).disabled).toBe(true)
  })
})
