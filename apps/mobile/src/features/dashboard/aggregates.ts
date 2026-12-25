// Counts per day for the calendar and the chart. Both read the same entries as the history, and a day is
// the device's own calendar day, so the three can never disagree (SC-010).
import { addDays, addMonths, format, startOfMonth } from 'date-fns'
import { resolvePeriod, type WeekDay } from './period'

export const dayKey = (date: Date) => format(date, 'yyyy-MM-dd')

/** Entries per local day, keyed by `YYYY-MM-DD`. */
export function countByDay(entries: readonly { loggedAt: Date }[]): Map<string, number> {
  const counts = new Map<string, number>()
  for (const entry of entries) {
    const key = dayKey(entry.loggedAt)
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return counts
}

export interface CalendarMark {
  /** The poop icon shows on any day with at least one entry. */
  icon: boolean
  /** The count shows as a badge only when there is more than one entry that day. */
  badge: number | null
}

export function calendarMark(counts: ReadonlyMap<string, number>, key: string): CalendarMark {
  const count = counts.get(key) ?? 0
  return { icon: count > 0, badge: count > 1 ? count : null }
}

/** The month that contains a date, as a half-open range of local days. */
export function monthRange(date: Date): { start: Date; end: Date } {
  const start = startOfMonth(date)
  return { start, end: addMonths(start, 1) }
}

/** The chart offers these three views and no others (FR-013). */
export const CHART_VIEWS = ['week', 'month', 'year'] as const
export type ChartView = (typeof CHART_VIEWS)[number]

export const CHART_VIEW_LABELS: Record<ChartView, string> = {
  week: 'Weekly',
  month: 'Monthly',
  year: 'Yearly',
}

export interface ChartPoint {
  /** `YYYY-MM-DD`. */
  day: string
  date: Date
  count: number
}

export interface ChartSeries {
  view: ChartView
  start: Date
  end: Date
  points: ChartPoint[]
  total: number
}

/** The period a chart view covers: the week, month, or year that contains `now`. */
export function chartRange(view: ChartView, now: Date, options: { weekStartsOn?: WeekDay } = {}) {
  const period = resolvePeriod({ key: view }, now, options)
  if (!period.ok) throw new Error('A preset period is always valid')
  return { start: period.start, end: period.end }
}

/** One point for every day of the period, with zero for days that have no entries (FR-012). */
export function chartSeries(
  entries: readonly { loggedAt: Date }[],
  view: ChartView,
  now: Date,
  options: { weekStartsOn?: WeekDay } = {},
): ChartSeries {
  const { start, end } = chartRange(view, now, options)
  const counts = countByDay(
    entries.filter((entry) => entry.loggedAt >= start && entry.loggedAt < end),
  )
  const points: ChartPoint[] = []
  for (let date = start; date < end; date = addDays(date, 1)) {
    const day = dayKey(date)
    points.push({ day, date, count: counts.get(day) ?? 0 })
  }
  return { view, start, end, points, total: points.reduce((sum, point) => sum + point.count, 0) }
}
