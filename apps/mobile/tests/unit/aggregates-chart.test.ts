// @vitest-environment node
// The line chart: one point per day, weekly, monthly, or yearly (US3 scenarios 5 to 7, SC-010).
import { describe, expect, test } from 'vitest'
import { CHART_VIEWS, chartSeries } from '../../src/features/dashboard/aggregates'

// Thursday 24 December 2026, 15:30.
const NOW = new Date(2026, 11, 24, 15, 30)
const at = (y: number, m: number, d: number, h = 12) => ({ loggedAt: new Date(y, m - 1, d, h) })

describe('the views', () => {
  test('are weekly, monthly, and yearly, and nothing else (scenario 7)', () => {
    expect([...CHART_VIEWS]).toEqual(['week', 'month', 'year'])
  })
})

describe('one point per day (scenario 5)', () => {
  test('week: seven days from the locale first day, with the day and the number of poops', () => {
    const series = chartSeries(
      [at(2026, 12, 22), at(2026, 12, 22, 18), at(2026, 12, 24)],
      'week',
      NOW,
      { weekStartsOn: 1 },
    )
    expect(series.points.map((p) => p.day)).toEqual([
      '2026-12-21',
      '2026-12-22',
      '2026-12-23',
      '2026-12-24',
      '2026-12-25',
      '2026-12-26',
      '2026-12-27',
    ])
    expect(series.points.map((p) => p.count)).toEqual([0, 2, 0, 1, 0, 0, 0])
  })

  test('week starting on Sunday', () => {
    const series = chartSeries([], 'week', NOW, { weekStartsOn: 0 })
    expect(series.points[0]?.day).toBe('2026-12-20')
    expect(series.points.at(-1)?.day).toBe('2026-12-26')
  })

  test('month: every day of the month', () => {
    const series = chartSeries([at(2026, 12, 1), at(2026, 12, 31)], 'month', NOW)
    expect(series.points).toHaveLength(31)
    expect(series.points[0]).toMatchObject({ day: '2026-12-01', count: 1 })
    expect(series.points[30]).toMatchObject({ day: '2026-12-31', count: 1 })
  })

  test('year: a point for every day of the year, 365 or 366 in a leap year', () => {
    expect(chartSeries([], 'year', NOW).points).toHaveLength(365)
    expect(chartSeries([], 'year', new Date(2028, 5, 1)).points).toHaveLength(366)
  })

  test('points run in order, one per day, and each carries its date', () => {
    const { points } = chartSeries([], 'month', NOW)
    expect(new Set(points.map((p) => p.day)).size).toBe(points.length)
    expect(points.map((p) => p.day)).toEqual([...points.map((p) => p.day)].sort())
    expect(points[3]?.date).toEqual(new Date(2026, 11, 4))
  })
})

describe('an empty period (scenario 6)', () => {
  test.each(CHART_VIEWS)('%s is a flat line at zero, not an error', (view) => {
    const series = chartSeries([], view, NOW)
    expect(series.points.length).toBeGreaterThanOrEqual(7)
    expect(series.points.every((p) => p.count === 0)).toBe(true)
    expect(series.total).toBe(0)
  })
})

describe('matching the history (SC-010)', () => {
  const entries = [
    at(2026, 12, 24, 8),
    at(2026, 12, 24, 13),
    at(2026, 12, 22),
    at(2026, 12, 12),
    at(2026, 12, 1),
    at(2026, 11, 30),
    at(2026, 3, 3),
    at(2025, 12, 31),
  ]

  test.each([
    ['week', 3],
    ['month', 5],
    ['year', 7],
  ] as const)(
    'the %s total equals the entries in that period, and the points add up to it',
    (view, expected) => {
      const series = chartSeries(entries, view, NOW, { weekStartsOn: 1 })
      expect(series.total).toBe(expected)
      expect(series.points.reduce((sum, p) => sum + p.count, 0)).toBe(expected)
    },
  )

  test('entries outside the period are left out', () => {
    const series = chartSeries([at(2026, 11, 30), at(2027, 1, 1)], 'month', NOW)
    expect(series.total).toBe(0)
  })

  test('a day is the device’s own day, so late evening stays on its day', () => {
    const series = chartSeries([at(2026, 12, 24, 23), at(2026, 12, 25, 0)], 'week', NOW, {
      weekStartsOn: 1,
    })
    expect(series.points.find((p) => p.day === '2026-12-24')?.count).toBe(1)
    expect(series.points.find((p) => p.day === '2026-12-25')?.count).toBe(1)
  })
})
