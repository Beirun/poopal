import type { LocationDetails, MapPoint } from '@poopal/shared'
import { ref } from 'vue'
import { ApiError, NetworkError } from '@/lib/api-client'
import { localEntryAt } from '@/lib/local-db/entered-here'
import { openLocalDb } from '@/lib/local-db'
import { services } from '@/lib/services'
import { boundsToBbox, viewportKey, type Bounds } from './map-data'

export type ToiletsProblem = 'offline' | null
export type DetailsProblem = 'loading' | 'gone' | 'offline' | null

/** The toilets for the area the map shows. Asks again only when the area really changed. */
export function useToilets() {
  const points = ref<MapPoint[]>([])
  const problem = ref<ToiletsProblem>(null)
  const loaded = ref(false)
  /** Goes up on every failed load, so each one can be told about, not only the first (FR-004b). */
  const failures = ref(0)
  let lastKey = ''
  let lastBounds: Bounds | null = null

  async function load(bounds: Bounds, force = false) {
    const key = viewportKey(bounds)
    if (!force && key === lastKey) return
    lastBounds = bounds
    try {
      const body = await services().api.get<{ items: MapPoint[] }>(
        `/v1/locations?bbox=${boundsToBbox(bounds)}`,
      )
      points.value = body.items
      problem.value = null
      lastKey = key
    } catch {
      // Keep what is on the map. The user can try again.
      problem.value = 'offline'
      failures.value += 1
    } finally {
      loaded.value = true
    }
  }

  const retry = () => (lastBounds ? load(lastBounds, true) : Promise.resolve())
  /** Fetches the same area again, for example after the server says a toilet was approved. */
  const refresh = retry

  return { points, problem, failures, loaded, load, retry, refresh }
}

/** One toilet's details, plus whether this device holds an entry there. */
export function useToiletDetails(owner: () => string | null) {
  const details = ref<LocationDetails | null>(null)
  const problem = ref<DetailsProblem>(null)
  const localEntry = ref(false)
  let token = 0

  async function open(id: string) {
    const mine = ++token
    details.value = null
    problem.value = 'loading'
    localEntry.value = false
    try {
      const [found, local] = await Promise.all([
        services().api.get<LocationDetails>(`/v1/locations/${id}`),
        openLocalDb().then((db) => localEntryAt(db, owner(), id)),
      ])
      if (mine !== token) return
      details.value = found
      localEntry.value = local
      problem.value = null
    } catch (error) {
      if (mine !== token) return
      const gone =
        (error instanceof ApiError && error.status === 404) ||
        (error as { code?: string }).code === 'not_found'
      problem.value = gone
        ? 'gone'
        : error instanceof NetworkError || (error as Error).name === 'NetworkError'
          ? 'offline'
          : 'offline'
    }
  }

  function close() {
    token++
    details.value = null
    problem.value = null
  }

  return { details, problem, localEntry, open, close }
}
