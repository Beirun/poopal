// The back button (Android's, or the browser's) closes an open drawer before it leaves the screen (T181).
import { describe, expect, test, vi } from 'vitest'
import { effectScope, nextTick, ref } from 'vue'
import { useBackCloses, type HistoryWindow } from '../../src/lib/back-closes'

/** A history with entries and a position, which fires popstate when back is pressed, like a browser. */
function fakeWindow() {
  const entries: unknown[] = [{ route: 'map' }]
  let index = 0
  const listeners = new Set<() => void>()
  const win: HistoryWindow = {
    history: {
      get state() {
        return entries[index]
      },
      pushState(state: unknown) {
        entries.splice(index + 1)
        entries.push(state)
        index += 1
      },
      back() {
        if (index === 0) return
        index -= 1
        for (const listener of [...listeners]) listener()
      },
    },
    addEventListener: (_type, listener) => void listeners.add(listener),
    removeEventListener: (_type, listener) => void listeners.delete(listener),
  }
  return { win, entries: () => entries.slice(0, index + 1), listeners }
}

function setUp() {
  const fake = fakeWindow()
  const open = ref(false)
  const close = vi.fn(() => {
    open.value = false
  })
  const scope = effectScope()
  scope.run(() => useBackCloses(() => open.value, close, fake.win))
  return { ...fake, open, close, scope }
}

describe('useBackCloses', () => {
  test('opening a drawer adds one step to the history, keeping what was there', async () => {
    const { open, entries } = setUp()
    open.value = true
    await nextTick()
    expect(entries()).toHaveLength(2)
    expect(entries()[1]).toMatchObject({ route: 'map' })
  })

  test('back closes the drawer and leaves the screen where it was', async () => {
    const { win, open, close, entries } = setUp()
    open.value = true
    await nextTick()
    win.history.back()
    await nextTick()
    expect(close).toHaveBeenCalledOnce()
    expect(open.value).toBe(false)
    expect(entries()).toEqual([{ route: 'map' }])
  })

  test('closing it another way removes the step, so the next back leaves the screen as before', async () => {
    const { open, close, entries, listeners } = setUp()
    open.value = true
    await nextTick()
    open.value = false
    await nextTick()
    expect(entries()).toEqual([{ route: 'map' }])
    expect(close).not.toHaveBeenCalled()
    expect(listeners.size).toBe(0)
  })

  test('a drawer closed by moving to another screen does not undo that move', async () => {
    const { win, open, entries } = setUp()
    open.value = true
    await nextTick()
    win.history.pushState({ route: 'settings' }, '')
    open.value = false
    await nextTick()
    expect(entries().at(-1)).toEqual({ route: 'settings' })
  })

  test('a cancelled close keeps the drawer open, with a step for the next back', async () => {
    const fake = fakeWindow()
    const open = ref(false)
    let allow = false
    const close = vi.fn(() => {
      if (allow) open.value = false
      return allow
    })
    effectScope().run(() => useBackCloses(() => open.value, close, fake.win))
    open.value = true
    await nextTick()
    fake.win.history.back()
    await nextTick()
    expect(open.value).toBe(true)
    expect(fake.entries()).toHaveLength(2)

    allow = true
    fake.win.history.back()
    await nextTick()
    expect(open.value).toBe(false)
    expect(fake.entries()).toEqual([{ route: 'map' }])
  })

  test('a drawer that goes away while open stops listening', async () => {
    const { open, scope, listeners } = setUp()
    open.value = true
    await nextTick()
    scope.stop()
    expect(listeners.size).toBe(0)
  })
})

describe('one step on top of another (the add form over the pinning step)', () => {
  test('closing the upper one takes its own step off and leaves the lower one open', async () => {
    const fake = fakeWindow()
    const lower = ref(false)
    const upper = ref(false)
    const closeLower = vi.fn(() => void (lower.value = false))
    const closeUpper = vi.fn(() => void (upper.value = false))
    const scope = effectScope()
    scope.run(() => {
      useBackCloses(() => lower.value, closeLower, fake.win)
      useBackCloses(() => upper.value, closeUpper, fake.win)
    })
    lower.value = true
    await nextTick()
    upper.value = true
    await nextTick()
    expect(fake.entries()).toHaveLength(3)

    // Closed another way (Escape, a swipe): the upper step goes, and the lower one must not take that as its back.
    upper.value = false
    await nextTick()
    expect(closeLower).not.toHaveBeenCalled()
    expect(lower.value).toBe(true)
    expect(fake.entries()).toHaveLength(2)

    // Back now closes the lower one.
    fake.win.history.back()
    await nextTick()
    expect(closeLower).toHaveBeenCalledOnce()
    scope.stop()
  })

  test('back with both open closes only the upper one first', async () => {
    const fake = fakeWindow()
    const lower = ref(false)
    const upper = ref(false)
    const closeLower = vi.fn(() => void (lower.value = false))
    const closeUpper = vi.fn(() => void (upper.value = false))
    const scope = effectScope()
    scope.run(() => {
      useBackCloses(() => lower.value, closeLower, fake.win)
      useBackCloses(() => upper.value, closeUpper, fake.win)
    })
    lower.value = true
    await nextTick()
    upper.value = true
    await nextTick()
    fake.win.history.back()
    await nextTick()
    expect(closeUpper).toHaveBeenCalledOnce()
    expect(closeLower).not.toHaveBeenCalled()
    scope.stop()
  })
})
