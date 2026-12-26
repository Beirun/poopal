// Place search and reverse lookup (research.md section 3.7). The API sits between the app and the provider
// so the user's address is not shared with it, results are cached, and the provider is never called more
// than once a second, as the public Nominatim service requires.
import type { Clock } from '../lib/clock'
import { systemClock } from '../lib/clock'
import { config } from '../lib/config'

export interface Place {
  name: string
  lat: number
  lng: number
  /** The area the place covers, when the service gives one, so the map can fit it on screen (FR-036). */
  bounds?: { south: number; west: number; north: number; east: number }
}

export interface GeocodeProvider {
  search(query: string): Promise<Place[]>
  /** A readable name for a point, or null when the provider has none. */
  reverse(lat: number, lng: number): Promise<string | null>
}

export interface Geocoder {
  search(query: string): Promise<Place[]>
  /** A name for a pin. Falls back to the coordinates when the provider has none or fails (spec assumption). */
  nameFor(lat: number, lng: number): Promise<string>
}

const DAY_MS = 24 * 3_600_000
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/** The same question asked with different spacing or capitals is the same question. */
export const normalizeQuery = (query: string) => query.trim().toLowerCase().replace(/\s+/g, ' ')

export const coordinateName = (lat: number, lng: number) => `${lat.toFixed(5)}, ${lng.toFixed(5)}`

export function createGeocoder(options: {
  provider: GeocodeProvider
  minGapMs?: number
  clock?: Clock
  ttlMs?: number
}): Geocoder {
  const clock = options.clock ?? systemClock
  const minGap = options.minGapMs ?? 1000
  const ttl = options.ttlMs ?? DAY_MS

  const cache = new Map<string, { at: number; places: Place[] }>()
  const inFlight = new Map<string, Promise<Place[]>>()

  // Every provider call goes through one chain, and each waits for the gap since the last one finished.
  let queue: Promise<unknown> = Promise.resolve()
  let lastCallAt = 0
  function throttled<T>(job: () => Promise<T>): Promise<T> {
    const run = queue.then(async () => {
      const wait = lastCallAt + minGap - Date.now()
      if (wait > 0) await sleep(wait)
      try {
        return await job()
      } finally {
        lastCallAt = Date.now()
      }
    })
    queue = run.catch(() => undefined)
    return run
  }

  return {
    async search(query) {
      const key = normalizeQuery(query)
      const hit = cache.get(key)
      if (hit && clock.now().getTime() - hit.at < ttl) return hit.places
      const pending = inFlight.get(key)
      if (pending) return pending
      const request = throttled(() => options.provider.search(key))
        .then((places) => {
          cache.set(key, { at: clock.now().getTime(), places })
          return places
        })
        .finally(() => inFlight.delete(key))
      inFlight.set(key, request)
      return request
    },
    async nameFor(lat, lng) {
      try {
        const name = await throttled(() => options.provider.reverse(lat, lng))
        return name?.trim() ? name : coordinateName(lat, lng)
      } catch {
        return coordinateName(lat, lng)
      }
    },
  }
}

interface NominatimItem {
  display_name: string
  lat: string
  lon: string
  /** [south, north, west, east], as strings. */
  boundingbox?: [string, string, string, string]
}

function boundsOf(item: NominatimItem): Place['bounds'] {
  if (!item.boundingbox) return undefined
  const [south, north, west, east] = item.boundingbox.map(Number) as [
    number,
    number,
    number,
    number,
  ]
  return [south, north, west, east].every(Number.isFinite)
    ? { south, west, north, east }
    : undefined
}

/**
 * A service that speaks the Nominatim API: the public Nominatim (development only), LocationIQ, or a
 * self-hosted Nominatim. It needs a User-Agent that names the app, never a library default. LocationIQ also
 * needs its key, sent as `key=`.
 */
export function createNominatimProvider(options: {
  baseUrl?: string
  key?: string
  userAgent: string
  fetchImpl?: typeof fetch
}): GeocodeProvider {
  const base = (options.baseUrl ?? 'https://nominatim.openstreetmap.org').replace(/\/+$/, '')
  const doFetch = options.fetchImpl ?? fetch
  const withKey = options.key ? `&key=${encodeURIComponent(options.key)}` : ''
  const get = async <T>(path: string): Promise<T> => {
    const response = await doFetch(`${base}${path}${withKey}`, {
      headers: { 'user-agent': options.userAgent, accept: 'application/json' },
    })
    if (!response.ok) throw new Error(`Geocoder answered ${response.status}`)
    return (await response.json()) as T
  }
  return {
    async search(query) {
      const items = await get<NominatimItem[]>(
        `/search?format=jsonv2&limit=5&q=${encodeURIComponent(query)}`,
      )
      return items.map((item) => {
        const bounds = boundsOf(item)
        return {
          name: item.display_name,
          lat: Number(item.lat),
          lng: Number(item.lon),
          ...(bounds ? { bounds } : {}),
        }
      })
    },
    async reverse(lat, lng) {
      const item = await get<{ display_name?: string }>(
        `/reverse?format=jsonv2&zoom=18&lat=${lat}&lon=${lng}`,
      )
      return item.display_name ?? null
    },
  }
}

let shared: Geocoder | null = null

/** The geocoder the running server uses. */
export const defaultGeocoder = (): Geocoder =>
  (shared ??= createGeocoder({
    provider: createNominatimProvider({
      baseUrl: config.geocoder.url,
      key: config.geocoder.key,
      userAgent: config.geocoder.userAgent,
    }),
  }))
