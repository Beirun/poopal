import { watch } from 'vue'

/**
 * Remembers what had focus when a drawer or dialog opened and puts focus back there when it closes, so a
 * keyboard or screen reader user lands where they were instead of at the top of the page. The library does
 * this only for a dialog opened from its own trigger, and ours are opened from state.
 */
export function useReturnFocus(isOpen: () => boolean | undefined) {
  let opener: HTMLElement | null = null

  /** Puts focus back once the closing drawer has let go of it. Gives up if the user went elsewhere. */
  function restoreWhenFree() {
    const target = opener
    opener = null
    if (!target) return
    let tries = 0
    const timer = setInterval(() => {
      tries += 1
      const current = document.activeElement
      const free = current === null || current === document.body
      if (free && target.isConnected) {
        target.focus({ preventScroll: true })
        clearInterval(timer)
      } else if (tries >= 30 || (!free && !current?.closest('[data-slot="drawer-content"]'))) {
        // Focus is somewhere the user chose, or the drawer never let go.
        clearInterval(timer)
      }
    }, 50)
  }

  watch(
    isOpen,
    (open, was) => {
      if (open && !was) {
        const active = document.activeElement
        opener = active instanceof HTMLElement && active !== document.body ? active : null
      } else if (!open && was) {
        restoreWhenFree()
      }
    },
    // Before the screen changes, while focus is still where the user left it.
    { flush: 'sync' },
  )
}
