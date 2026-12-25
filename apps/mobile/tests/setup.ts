// Runs before every test file. The test environment reports "reduce motion", so charts and drawers skip
// their animations. That keeps tests fast and deterministic, and it is the same switch a user turns on
// (FR-004). happy-dom also lacks parts of SVG that the chart's transitions use.
import { enableAutoUnmount } from '@vue/test-utils'
import { afterEach, vi } from 'vitest'

// Unmount every component after its test. A chart's tooltip keeps a throttled timer that only its
// destroy step cancels, so a mounted chart could fire it after the test environment was gone and
// fail the run with "document is not defined".
enableAutoUnmount(afterEach)

vi.stubGlobal('matchMedia', (query: string) => ({
  matches: query.includes('prefers-reduced-motion'),
  media: query,
  onchange: null,
  addEventListener: () => {},
  removeEventListener: () => {},
  addListener: () => {},
  removeListener: () => {},
  dispatchEvent: () => false,
}))
