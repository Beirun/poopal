// Accessibility rules that need no browser: names on icon buttons, tap-target sizes in the shared controls,
// focus returning after a drawer, and reduced motion (FR-001, FR-004; Principle V). The browser checks in
// `tests/e2e/a11y.spec.ts` measure the real screens.
import { flushPromises, mount } from '@vue/test-utils'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import ListButton from '../../src/features/map/ListButton.vue'
import LocationsListDrawer from '../../src/features/map/LocationsListDrawer.vue'
import ReviewDialog from '../../src/features/map/ReviewDialog.vue'
import { buttonVariants } from '../../src/components/ui/button'
import { DURATION, motionDuration, TRANSITION } from '../../src/lib/motion'
import { useReturnFocus } from '../../src/lib/return-focus'

const source = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8')
const mounted: ReturnType<typeof mount>[] = []

beforeEach(() => setActivePinia(createPinia()))
afterEach(() => {
  for (const wrapper of mounted.splice(0)) wrapper.unmount()
  document.body.innerHTML = ''
  vi.useRealTimers()
})

/** Every button that shows only an icon has to say what it does. */
function unnamed(root: ParentNode) {
  return Array.from(root.querySelectorAll('button, a[href]'))
    .filter((el) => !el.closest('[aria-hidden="true"]'))
    .filter((el) => (el.textContent ?? '').trim() === '')
    .filter(
      (el) =>
        !el.getAttribute('aria-label') &&
        !el.getAttribute('aria-labelledby') &&
        !el.getAttribute('title'),
    )
    .map((el) => el.outerHTML.slice(0, 80))
}

describe('icon buttons have a name', () => {
  test('the list button', () => {
    const wrapper = mount(ListButton)
    mounted.push(wrapper)
    expect(unnamed(wrapper.element)).toEqual([])
  })

  test('the list drawer, in the list and in the details view', async () => {
    const item = {
      id: '00000000-0000-4000-8000-000000000001',
      addressText: 'A',
      status: 'pending' as const,
      voteCount: 0,
      myVote: null,
      isOwn: false,
      lat: 1,
      lng: 1,
    }
    for (const selectedId of [null, item.id]) {
      for (const old of mounted.splice(0)) old.unmount()
      const wrapper = mount(LocationsListDrawer, {
        props: {
          open: true,
          items: [item],
          status: 'ready',
          hasMore: false,
          moreFailed: false,
          selectedId,
          details: null,
          detailsProblem: selectedId ? 'loading' : null,
          isAdmin: true,
        },
        attachTo: document.body,
        global: { stubs: { PinMap: true } },
      })
      mounted.push(wrapper)
      await flushPromises()
      expect(unnamed(document.body), String(selectedId)).toEqual([])
    }
  })

  test('the approve and disapprove buttons say which location they are for', async () => {
    const item = {
      id: '00000000-0000-4000-8000-000000000001',
      addressText: 'City Mall',
      status: 'pending' as const,
      voteCount: 0,
      myVote: null,
      isOwn: false,
      lat: 1,
      lng: 1,
    }
    const wrapper = mount(LocationsListDrawer, {
      props: {
        open: true,
        items: [item],
        status: 'ready',
        hasMore: false,
        moreFailed: false,
        selectedId: null,
        details: null,
        detailsProblem: null,
        isAdmin: true,
      },
      attachTo: document.body,
    })
    mounted.push(wrapper)
    await flushPromises()
    const labels = Array.from(document.body.querySelectorAll('[data-testid$="-button"]')).map((b) =>
      b.getAttribute('aria-label'),
    )
    expect(labels).toEqual(['Approve City Mall', 'Disapprove City Mall'])
  })

  test('decorative icons are hidden from screen readers', () => {
    const wrapper = mount(ListButton)
    mounted.push(wrapper)
    for (const svg of wrapper.element.querySelectorAll('svg'))
      expect(svg.getAttribute('aria-hidden')).toBe('true')
  })
})

describe('tap targets in the shared controls (FR-001)', () => {
  test('a default button and an icon button are at least 44 px', () => {
    expect(buttonVariants({ size: 'default' })).toContain('h-11')
    expect(buttonVariants({ size: 'icon' })).toContain('size-11')
    expect(buttonVariants({ size: 'lg' })).toMatch(/h-1[2-9]/)
  })

  test('a text field is at least 44 px tall', () => {
    expect(source('src/components/ui/input/Input.vue')).toMatch(/\bh-11\b/)
  })

  test('the touch-target utility is 44 px each way', () => {
    expect(source('src/styles/theme.css')).toMatch(
      /@utility touch-target \{[^}]*min-height: 44px[^}]*min-width: 44px/s,
    )
  })
})

describe('focus returns after a drawer closes', () => {
  function harness() {
    const open = ref(false)
    const Probe = defineComponent({
      setup() {
        useReturnFocus(() => open.value)
        return () => h('button', { id: 'opener' }, 'Open')
      },
    })
    const wrapper = mount(Probe, { attachTo: document.body })
    mounted.push(wrapper)
    return { open, opener: wrapper.get('#opener').element as HTMLButtonElement }
  }

  test('puts focus back on what opened it, once nothing else holds it', async () => {
    vi.useFakeTimers()
    const { open, opener } = harness()
    opener.focus()
    open.value = true
    await nextTick()
    const inside = document.createElement('button')
    document.body.append(inside)
    inside.focus()
    open.value = false
    inside.remove()
    await nextTick()
    await vi.advanceTimersByTimeAsync(200)
    expect(document.activeElement).toBe(opener)
  })

  test('leaves focus alone when the user moved it somewhere else', async () => {
    vi.useFakeTimers()
    const { open, opener } = harness()
    opener.focus()
    open.value = true
    await nextTick()
    open.value = false
    await nextTick()
    const elsewhere = document.createElement('input')
    document.body.append(elsewhere)
    elsewhere.focus()
    await vi.advanceTimersByTimeAsync(2000)
    expect(document.activeElement).toBe(elsewhere)
  })

  test('does nothing when nothing had focus', async () => {
    vi.useFakeTimers()
    const { open } = harness()
    ;(document.activeElement as HTMLElement | null)?.blur()
    open.value = true
    await nextTick()
    open.value = false
    await nextTick()
    await vi.advanceTimersByTimeAsync(2000)
    expect(document.activeElement).toBe(document.body)
  })
})

describe('a dialog names itself', () => {
  test('the review dialog has a title and a description for a screen reader', async () => {
    const wrapper = mount(ReviewDialog, {
      props: { open: true, action: 'approve', name: 'City Mall' },
      attachTo: document.body,
    })
    mounted.push(wrapper)
    await flushPromises()
    const dialog = document.body.querySelector('[role="alertdialog"]')!
    expect(dialog.getAttribute('aria-labelledby')).toBeTruthy()
    expect(dialog.getAttribute('aria-describedby')).toBeTruthy()
    expect(document.getElementById(dialog.getAttribute('aria-labelledby')!)!.textContent).toMatch(
      /approve/i,
    )
  })
})

describe('reduced motion (FR-004)', () => {
  test('every animation in the app takes its time from one place, and it is zero when asked for less motion', () => {
    expect(motionDuration(DURATION.base, { reduced: true })).toBe(0)
    expect(TRANSITION(DURATION.slow, { reduced: true }).duration).toBe(0)
    expect(motionDuration(DURATION.base, { reduced: false })).toBe(DURATION.base)
  })

  test('standard animations last between 150 and 300 ms', () => {
    for (const seconds of Object.values(DURATION)) {
      expect(seconds).toBeGreaterThanOrEqual(0.15)
      expect(seconds).toBeLessThanOrEqual(0.3)
    }
  })

  test('the stylesheet switches off animations and transitions for people who ask', () => {
    const css = source('src/styles/theme.css')
    const block = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'))
    expect(block).toMatch(/animation-duration:\s*0(\.0+1)?ms/)
    expect(block).toMatch(/transition-duration:\s*0(\.0+1)?ms/)
  })

  test('the test environment itself reports reduced motion, as the other tests rely on', () => {
    expect(window.matchMedia('(prefers-reduced-motion: reduce)').matches).toBe(true)
  })
})
