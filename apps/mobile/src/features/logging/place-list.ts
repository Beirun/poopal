import { LIMITS, type NearbyPoint } from '@poopal/shared'
import type { Position } from '@/lib/geolocation'

/** Why the nearest toilets could not be listed. The two placeholders are still offered. */
export type PlaceProblem = 'no-position' | 'offline' | 'none-nearby'

export type PlaceRow =
  | { kind: 'home'; id: 'home'; label: 'Home' }
  | { kind: 'unpinned'; id: 'unpinned'; label: 'Unpinned Location' }
  | { kind: 'location'; id: string; locationId: string; label: string; distanceMeters: number }

const NOTES: Record<PlaceProblem, string> = {
  'no-position': 'Turn on location to see toilets near you.',
  offline: "You're offline, so nearby toilets can't load.",
  'none-nearby': 'No toilets near you yet.',
}

/**
 * Home first, Unpinned Location second, always (FR-015). They are placeholders and are not linked to any
 * location record (FR-017). The nearest approved toilets follow, nearest first, at most 10.
 */
export function buildPlaceList(input: { nearby: NearbyPoint[]; problem: PlaceProblem | null }) {
  const toilets = [...input.nearby]
    .sort((a, b) => a.distanceMeters - b.distanceMeters)
    .slice(0, LIMITS.nearbyLimit)
    .map((point): PlaceRow => ({
      kind: 'location',
      id: point.id,
      locationId: point.id,
      label: point.addressText,
      distanceMeters: point.distanceMeters,
    }))
  const rows: PlaceRow[] = [
    { kind: 'home', id: 'home', label: 'Home' },
    { kind: 'unpinned', id: 'unpinned', label: 'Unpinned Location' },
    ...toilets,
  ]
  return { rows, note: input.problem ? NOTES[input.problem] : null }
}

export function formatDistance(meters: number): string {
  return meters < 999.5 ? `${Math.round(meters)} m` : `${(meters / 1000).toFixed(1)} km`
}

/**
 * Finds the toilets near the device. Any failure becomes a problem instead of an error, because logging
 * must always work with Home and Unpinned Location (FR-019).
 */
export async function loadPlaces(deps: {
  getPosition: () => Promise<Position | null>
  fetchNearby: (position: Position) => Promise<{ items: NearbyPoint[] }>
}): Promise<{ nearby: NearbyPoint[]; problem: PlaceProblem | null }> {
  const position = await deps.getPosition()
  if (!position) return { nearby: [], problem: 'no-position' }
  try {
    const { items } = await deps.fetchNearby(position)
    return items.length === 0
      ? { nearby: [], problem: 'none-nearby' }
      : { nearby: items, problem: null }
  } catch {
    return { nearby: [], problem: 'offline' }
  }
}
