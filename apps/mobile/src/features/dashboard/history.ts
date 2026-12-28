// Shared by the history on the Dashboard and the full history drawer (FR-009 to FR-009d).
import { format, startOfDay } from 'date-fns'
import type { LocalEntry } from '@/lib/local-db/entry-repo'

/** Home, Unpinned Location, or the toilet's name copied when the entry was saved (FR-009). */
export const placeLabel = (entry: Pick<LocalEntry, 'placeKind' | 'locationLabel'>) =>
  entry.placeKind === 'home'
    ? 'Home'
    : entry.placeKind === 'unpinned'
      ? 'Unpinned Location'
      : (entry.locationLabel ?? 'Toilet')

/** "Today", "Yesterday", or the weekday and date, such as "Wednesday, December 23" (FR-009c). */
export function dayLabel(day: Date, now: Date): string {
  const today = startOfDay(now)
  const diff = Math.round((today.getTime() - startOfDay(day).getTime()) / 86_400_000)
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Yesterday'
  return format(day, 'EEEE, MMMM d')
}

export interface DayGroup {
  /** `YYYY-MM-DD`, in local time. */
  key: string
  day: Date
  entries: LocalEntry[]
}

/** Entries, newest first, split into days, newest day first. */
export function groupByDay(entries: readonly LocalEntry[]): DayGroup[] {
  const groups: DayGroup[] = []
  for (const entry of entries) {
    const key = format(entry.loggedAt, 'yyyy-MM-dd')
    const last = groups.at(-1)
    if (last?.key === key) last.entries.push(entry)
    else groups.push({ key, day: startOfDay(entry.loggedAt), entries: [entry] })
  }
  return groups
}

/**
 * The day to scroll to for a chosen date: that day if it has entries, otherwise the nearest earlier day that
 * does, or the oldest day when the date is before every entry (FR-009d).
 */
export function nearestDayOnOrBefore(groups: readonly DayGroup[], date: Date): DayGroup | null {
  const target = startOfDay(date).getTime()
  for (const group of groups) if (group.day.getTime() <= target) return group
  return groups.at(-1) ?? null
}
