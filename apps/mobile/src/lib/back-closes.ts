import { getCurrentScope, onScopeDispose, watch } from 'vue'

/** The parts of `window` this needs, so tests can pass a fake history. */
export interface HistoryWindow {
  history: Pick<History, 'state' | 'pushState' | 'back'>
  addEventListener(type: 'popstate', listener: () => void): void
  removeEventListener(type: 'popstate', listener: () => void): void
}

const KEY = 'poopalDrawer'
let nextToken = 1

/**
 * Lets the back button close an open drawer before it leaves the screen. Android's back button walks the
 * WebView history like the browser's does, so opening a drawer adds one history step for the same screen, and
 * going back closes the drawer instead of leaving. Closing the drawer any other way (its close button, a swipe,
 * saving) takes that step off again, so the next back leaves the screen as it always did.
 *
 * The router's own fields in `history.state` are kept, so the router treats the extra step as the same place.
 */
export function useBackCloses(
  isOpen: () => boolean | undefined,
  /** Closes the drawer. Returns false when the close was cancelled and the drawer stays open. */
  close: () => boolean | void,
  win: HistoryWindow = window,
) {
  let token = 0

  function addStep() {
    token = nextToken++
    const state = win.history.state as Record<string, unknown> | null
    win.history.pushState({ ...state, [KEY]: token }, '')
    win.addEventListener('popstate', onPop)
  }

  function onPop() {
    if (!token) return
    // A step above this one went away (another drawer over it closed), so this one is still open.
    const state = win.history.state as Record<string, unknown> | null
    if (state?.[KEY] === token) return
    token = 0
    win.removeEventListener('popstate', onPop)
    // Back already took the step off. A cancelled close leaves the drawer open, so it needs a new one.
    if (close() === false) addStep()
  }

  watch(isOpen, (open, was) => {
    if (open && !was) {
      addStep()
    } else if (!open && was && token) {
      const mine = token
      token = 0
      win.removeEventListener('popstate', onPop)
      // Take the step off only while it is still the current one. If the drawer closed because the app moved
      // to another screen, going back would undo that move.
      const state = win.history.state as Record<string, unknown> | null
      if (state?.[KEY] === mine) win.history.back()
    }
  })

  if (getCurrentScope()) {
    onScopeDispose(() => {
      // The drawer went away while open, for example with its screen. Its step stays in the history, where
      // back simply returns to that screen.
      if (token) win.removeEventListener('popstate', onPop)
      token = 0
    })
  }
}

/**
 * Resolves on the next back step the browser finishes, or after `timeoutMs` if none comes. A screen that closes
 * one drawer and then opens something else with its own step waits for this in between, since the first
 * drawer takes its step off with `history.back()`, which lands a moment later and would otherwise take the new
 * step instead.
 */
export function nextPopstate(win: HistoryWindow = window, timeoutMs = 300): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer)
      win.removeEventListener('popstate', done)
      resolve()
    }
    const timer = setTimeout(done, timeoutMs)
    win.addEventListener('popstate', done)
  })
}
