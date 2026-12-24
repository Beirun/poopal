import {
  addDays,
  addMonths,
  addYears,
  isValid,
  parseISO,
  startOfDay,
  startOfMonth,
  startOfWeek,
  startOfYear,
} from 'date-fns'

export type WeekDay = 0 | 1 | 2 | 3 | 4 | 5 | 6

export type PeriodInput =
  | { key: 'today' | 'week' | 'month' | 'year' }
  /** `from` and `to` are calendar dates (`YYYY-MM-DD`). Both days are included. */
  | { key: 'custom'; from: string; to: string }

export type PeriodResult =
  | { ok: true; key: PeriodInput['key']; start: Date; end: Date }
  | { ok: false; reason: 'end-before-start' | 'incomplete' }

export type Period = Extract<PeriodResult, { ok: true }>

export const PRESETS = [
  { key: 'today', label: 'Today' },
  { key: 'week', label: 'This week' },
  { key: 'month', label: 'This month' },
  { key: 'year', label: 'This year' },
] as const

/** The first day of the week for a locale: 0 is Sunday, 1 is Monday. Monday when it cannot be read. */
export function localeFirstDay(locale: string): WeekDay {
  try {
    const intl = new Intl.Locale(locale) as Intl.Locale & {
      getWeekInfo?: () => { firstDay: number }
      weekInfo?: { firstDay: number }
    }
    const first = (intl.getWeekInfo?.() ?? intl.weekInfo)?.firstDay
    if (first === undefined) return 1
    return (first === 7 ? 0 : first) as WeekDay
  } catch {
    return 1
  }
}

/**
 * Turns a choice into a half-open range `[start, end)` in the device's local time, so a day is the
 * device's calendar day (spec assumption on time zones).
 */
export function resolvePeriod(
  input: PeriodInput,
  now: Date,
  options: { weekStartsOn?: WeekDay } = {},
): PeriodResult {
  const today = startOfDay(now)
  switch (input.key) {
    case 'today':
      return { ok: true, key: 'today', start: today, end: addDays(today, 1) }
    case 'week': {
      const start = startOfWeek(now, { weekStartsOn: options.weekStartsOn ?? 1 })
      return { ok: true, key: 'week', start, end: addDays(start, 7) }
    }
    case 'month': {
      const start = startOfMonth(now)
      return { ok: true, key: 'month', start, end: addMonths(start, 1) }
    }
    case 'year': {
      const start = startOfYear(now)
      return { ok: true, key: 'year', start, end: addYears(start, 1) }
    }
    case 'custom': {
      const from = input.from ? parseISO(input.from) : null
      const to = input.to ? parseISO(input.to) : null
      if (!from || !to || !isValid(from) || !isValid(to)) return { ok: false, reason: 'incomplete' }
      if (to < from) return { ok: false, reason: 'end-before-start' }
      return { ok: true, key: 'custom', start: startOfDay(from), end: addDays(startOfDay(to), 1) }
    }
  }
}

export const contains = (period: { start: Date; end: Date }, moment: Date) =>
  moment >= period.start && moment < period.end
