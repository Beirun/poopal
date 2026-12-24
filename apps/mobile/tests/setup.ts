// Runs before every test file. The test environment reports "reduce motion", so charts and drawers skip
// their animations. That keeps tests fast and deterministic, and it is the same switch a user turns on
// (FR-004). happy-dom also lacks parts of SVG that the chart's transitions use.
import { vi } from 'vitest'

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
