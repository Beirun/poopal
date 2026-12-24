// Animation timing in one place. FR-004: standard animations last between 150 and 300 ms, and the
// user's "reduce motion" setting turns them off.
export const DURATION = { fast: 0.15, base: 0.22, slow: 0.3 } as const

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true

export const motionDuration = (seconds: number, options: { reduced?: boolean } = {}) =>
  (options.reduced ?? prefersReducedMotion()) ? 0 : seconds

/** A transition for `motion-v`'s `transition` prop. */
export const TRANSITION = (
  seconds: number = DURATION.base,
  options: { reduced?: boolean } = {},
) => ({
  duration: motionDuration(seconds, options),
  ease: 'easeOut' as const,
})
