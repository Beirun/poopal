// Shared by the history on the Dashboard and the full history drawer (FR-009 to FR-009d).
import type { LocalEntry } from '@/lib/local-db/entry-repo'

export { dayLabel } from '@/lib/day-groups'

/** Home, Unpinned Location, or the toilet's name copied when the entry was saved (FR-009). */
export const placeLabel = (entry: Pick<LocalEntry, 'placeKind' | 'locationLabel'>) =>
  entry.placeKind === 'home'
    ? 'Home'
    : entry.placeKind === 'unpinned'
      ? 'Unpinned Location'
      : (entry.locationLabel ?? 'Toilet')
