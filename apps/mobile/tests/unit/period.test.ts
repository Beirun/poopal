// @vitest-environment node
// Period selection for the count card, history, and (later) the calendar (US1 scenarios 2 and 3).
import { describe, expect, test } from 'vitest'
import { contains, localeFirstDay, resolvePeriod } from '../../src/features/dashboard/period'

// Thursday 24 December 2026, mid-afternoon, in the machine's own time zone.
const now = new Date(2026, 11, 24, 15, 30)
const at = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m - 1, d, h, min)

describe('presets', () => {
  test('today runs from midnight to the next midnight', () => {
    const period = resolvePeriod({ key: 'today' }, now)
    expect(period).toMatchObject({ ok: true, start: at(2026, 12, 24), end: at(2026, 12, 25) })
  })

  test('this week starts on the locale first day (Monday or Sunday)', () => {
    expect(resolvePeriod({ key: 'week' }, now, { weekStartsOn: 1 })).toMatchObject({
      start: at(2026, 12, 21),
      end: at(2026, 12, 28),
    })
    expect(resolvePeriod({ key: 'week' }, now, { weekStartsOn: 0 })).toMatchObject({
      start: at(2026, 12, 20),
      end: at(2026, 12, 27),
    })
  })

  test('this month and this year', () => {
    expect(resolvePeriod({ key: 'month' }, now)).toMatchObject({
      start: at(2026, 12, 1),
      end: at(2027, 1, 1),
    })
    expect(resolvePeriod({ key: 'year' }, now)).toMatchObject({
      start: at(2026, 1, 1),
      end: at(2027, 1, 1),
    })
  })

  test('an entry belongs to a period when it falls inside, and the end moment is outside', () => {
    const period = resolvePeriod({ key: 'today' }, now)
    if (!period.ok) throw new Error('expected a period')
    expect(contains(period, at(2026, 12, 24, 0, 0))).toBe(true)
    expect(contains(period, at(2026, 12, 24, 23, 59))).toBe(true)
    expect(contains(period, at(2026, 12, 25, 0, 0))).toBe(false)
    expect(contains(period, at(2026, 12, 23, 23, 59))).toBe(false)
  })
})

describe('a specific range', () => {
  test('includes both the start day and the end day', () => {
    const period = resolvePeriod({ key: 'custom', from: '2026-12-10', to: '2026-12-12' }, now)
    if (!period.ok) throw new Error('expected a period')
    expect(period.start).toEqual(at(2026, 12, 10))
    expect(period.end).toEqual(at(2026, 12, 13))
    expect(contains(period, at(2026, 12, 12, 23, 59))).toBe(true)
    expect(contains(period, at(2026, 12, 13, 0, 0))).toBe(false)
  })

  test('a single day is a valid range', () => {
    const period = resolvePeriod({ key: 'custom', from: '2026-12-10', to: '2026-12-10' }, now)
    expect(period.ok).toBe(true)
  })

  test('an end date before the start date is invalid, with a reason', () => {
    expect(resolvePeriod({ key: 'custom', from: '2026-12-12', to: '2026-12-10' }, now)).toEqual({
      ok: false,
      reason: 'end-before-start',
    })
  })

  test('a missing date is incomplete, not an error', () => {
    expect(resolvePeriod({ key: 'custom', from: '2026-12-12', to: '' }, now)).toEqual({
      ok: false,
      reason: 'incomplete',
    })
  })

  test('future days are allowed and simply hold no entries', () => {
    const period = resolvePeriod({ key: 'custom', from: '2026-12-30', to: '2027-01-05' }, now)
    expect(period.ok).toBe(true)
  })
})

describe('the first day of the week', () => {
  test('follows the locale', () => {
    expect(localeFirstDay('en-US')).toBe(0)
    expect(localeFirstDay('en-GB')).toBe(1)
  })

  test('falls back to Monday for a locale it cannot read', () => {
    expect(localeFirstDay('not a locale')).toBe(1)
  })
})
