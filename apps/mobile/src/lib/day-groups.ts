// Lists split into days, newest first, as the full history and Suggestion History show them (FR-009c, FR-052f).
import { format, startOfDay } from 'date-fns'

/** "Today", "Yesterday", or the weekday and date, such as "Wednesday, December 23" (FR-009c). */
export function dayLabel(day: Date, now: Date): string {
  const today = startOfDay(now)
  const diff = Math.round((today.getTime() - startOfDay(day).getTime()) / 86_400_000)
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Yesterday'
  return format(day, 'EEEE, MMMM d')
}

export interface DayGroup<T> {
  /** `YYYY-MM-DD`, in local time. */
  key: string
  day: Date
  items: T[]
}

/** Items, newest first, split into days, newest day first. `dateOf` says which day an item belongs to. */
export function groupByDay<T>(items: readonly T[], dateOf: (item: T) => Date): DayGroup<T>[] {
  const groups: DayGroup<T>[] = []
  for (const item of items) {
    const date = dateOf(item)
    const key = format(date, 'yyyy-MM-dd')
    const last = groups.at(-1)
    if (last?.key === key) last.items.push(item)
    else groups.push({ key, day: startOfDay(date), items: [item] })
  }
  return groups
}

/**
 * The day to scroll to for a chosen date: that day if it has items, otherwise the nearest earlier day that
 * does, or the oldest day when the date is before every item (FR-009d).
 */
export function nearestDayOnOrBefore<T>(
  groups: readonly DayGroup<T>[],
  date: Date,
): DayGroup<T> | null {
  const target = startOfDay(date).getTime()
  for (const group of groups) if (group.day.getTime() <= target) return group
  return groups.at(-1) ?? null
}
