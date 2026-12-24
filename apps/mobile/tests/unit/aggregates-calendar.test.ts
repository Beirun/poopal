// @vitest-environment node
// What the calendar shows for each day (US3 scenarios 1 to 3, SC-010).
import { describe, expect, test } from 'vitest'
import {
  calendarMark,
  countByDay,
  dayKey,
  monthRange,
} from '../../src/features/dashboard/aggregates'

const at = (y: number, m: number, d: number, h = 12, min = 0) => ({
  loggedAt: new Date(y, m - 1, d, h, min),
})

describe('dayKey', () => {
  test('is the local calendar day as YYYY-MM-DD', () => {
    expect(dayKey(new Date(2026, 11, 4, 0, 0))).toBe('2026-12-04')
    expect(dayKey(new Date(2026, 11, 4, 23, 59))).toBe('2026-12-04')
  })
})

describe('countByDay', () => {
  test('counts the entries on each local day', () => {
    const counts = countByDay([
      at(2026, 12, 24, 8),
      at(2026, 12, 24, 13),
      at(2026, 12, 24, 20),
      at(2026, 12, 22),
    ])
    expect(counts.get('2026-12-24')).toBe(3)
    expect(counts.get('2026-12-22')).toBe(1)
    expect(counts.size).toBe(2)
  })

  test('puts 23:59 and 00:01 on different days, because a day is the device’s own day', () => {
    const counts = countByDay([at(2026, 12, 24, 23, 59), at(2026, 12, 25, 0, 1)])
    expect(counts.get('2026-12-24')).toBe(1)
    expect(counts.get('2026-12-25')).toBe(1)
  })

  test('is empty for no entries', () => {
    expect(countByDay([]).size).toBe(0)
  })
})

describe('calendarMark', () => {
  const counts = countByDay([
    at(2026, 12, 24, 8),
    at(2026, 12, 23, 8),
    at(2026, 12, 23, 9),
    at(2026, 12, 23, 10),
  ])

  test('one entry gives the poop icon and no badge (scenario 1)', () => {
    expect(calendarMark(counts, '2026-12-24')).toEqual({ icon: true, badge: null })
  })

  test('three entries give the icon and a badge of 3 (scenario 2)', () => {
    expect(calendarMark(counts, '2026-12-23')).toEqual({ icon: true, badge: 3 })
  })

  test('two entries already get a badge', () => {
    expect(calendarMark(countByDay([at(2026, 12, 1), at(2026, 12, 1)]), '2026-12-01')).toEqual({
      icon: true,
      badge: 2,
    })
  })

  test('a day with no entries shows nothing (scenario 3)', () => {
    expect(calendarMark(counts, '2026-12-25')).toEqual({ icon: false, badge: null })
  })
})

describe('monthRange', () => {
  test('runs from the first of the month to the first of the next, half open', () => {
    expect(monthRange(new Date(2026, 11, 15, 9))).toEqual({
      start: new Date(2026, 11, 1),
      end: new Date(2027, 0, 1),
    })
    expect(monthRange(new Date(2028, 1, 29))).toEqual({
      start: new Date(2028, 1, 1),
      end: new Date(2028, 2, 1),
    })
  })
})
