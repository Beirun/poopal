// @vitest-environment node
import { describe, expect, test } from 'vitest'
import { DURATION, motionDuration, TRANSITION } from '../../src/lib/motion'

describe('motion helper', () => {
  test('keeps every standard animation between 150 and 300 ms (FR-004)', () => {
    for (const seconds of Object.values(DURATION)) {
      expect(seconds).toBeGreaterThanOrEqual(0.15)
      expect(seconds).toBeLessThanOrEqual(0.3)
    }
  })

  test('drops the duration to zero when the user asks for reduced motion', () => {
    expect(motionDuration(DURATION.base, { reduced: false })).toBe(DURATION.base)
    expect(motionDuration(DURATION.base, { reduced: true })).toBe(0)
  })

  test('transition presets follow the same rule', () => {
    expect(TRANSITION(DURATION.fast, { reduced: true }).duration).toBe(0)
    expect(TRANSITION(DURATION.fast, { reduced: false }).duration).toBe(DURATION.fast)
  })
})
