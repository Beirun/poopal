import type { MapPoint } from '@poopal/shared'
import type { MapTarget } from './map-data'
import { computed, ref } from 'vue'
import { services } from '@/lib/services'

export type SearchResult =
  | { kind: 'toilet'; id: string; label: string; lat: number; lng: number }
  | {
      kind: 'place'
      id: string
      label: string
      lat: number
      lng: number
      /** The area the place covers, so the map can fit it (FR-036). */
      bounds?: MapTarget['bounds']
    }

const MIN_LENGTH = 2

/**
 * The search bar's state. It searches when the user submits and never while they type, as the public
 * geocoder forbids as-you-type search (research.md section 3.7).
 */
export function useSearch() {
  const query = ref('')
  const results = ref<SearchResult[]>([])
  const status = ref<'idle' | 'busy' | 'done' | 'unavailable'>('idle')

  const canSearch = computed(() => query.value.trim().length >= MIN_LENGTH)
  const empty = computed(() => status.value === 'done' && results.value.length === 0)

  async function submit() {
    if (!canSearch.value) return
    status.value = 'busy'
    try {
      const body = await services().api.get<{
        places: { name: string; lat: number; lng: number; bounds?: MapTarget['bounds'] }[]
        locations: MapPoint[]
      }>(`/v1/geocode?q=${encodeURIComponent(query.value.trim())}`)
      // Saved toilets come first, since finding a toilet is what the app is for.
      results.value = [
        ...body.locations.map((l): SearchResult => ({
          kind: 'toilet',
          id: l.id,
          label: l.addressText,
          lat: l.lat,
          lng: l.lng,
        })),
        ...body.places.map((p, index): SearchResult => ({
          kind: 'place',
          id: `place-${index}`,
          label: p.name,
          lat: p.lat,
          lng: p.lng,
          ...(p.bounds ? { bounds: p.bounds } : {}),
        })),
      ]
      status.value = 'done'
    } catch {
      results.value = []
      status.value = 'unavailable'
    }
  }

  function clear() {
    results.value = []
    status.value = 'idle'
  }

  return { query, results, status, canSearch, empty, submit, clear }
}
