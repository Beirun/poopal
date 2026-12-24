// @vitest-environment node
// The places offered in the Log new entry drawer (US2 scenarios 2, 3, and 12; SC-016, SC-017).
import type { NearbyPoint } from '@poopal/shared'
import { describe, expect, test, vi } from 'vitest'
import { formatDistance, loadPlaces } from '../../src/features/logging/place-list'
import { NetworkError } from '../../src/lib/api-client'
import { buildPlaceList } from '../../src/features/logging/place-list'

const toilet = (n: number, meters: number): NearbyPoint => ({
  id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
  lat: 14.6,
  lng: 121,
  addressText: `Toilet ${n}`,
  distanceMeters: meters,
})

describe('buildPlaceList', () => {
  test('puts Home first and Unpinned Location second, always', () => {
    for (const nearby of [[], [toilet(1, 50)], [toilet(2, 900), toilet(1, 50)]]) {
      const { rows } = buildPlaceList({ nearby, problem: null })
      expect(rows[0]).toMatchObject({ kind: 'home', label: 'Home' })
      expect(rows[1]).toMatchObject({ kind: 'unpinned', label: 'Unpinned Location' })
    }
  })

  test('Home and Unpinned Location carry no location (FR-017)', () => {
    const { rows } = buildPlaceList({ nearby: [toilet(1, 50)], problem: null })
    expect(rows[0]).not.toHaveProperty('locationId')
    expect(rows[1]).not.toHaveProperty('locationId')
  })

  test('lists the nearest toilets after them, nearest first, with their distance', () => {
    const { rows } = buildPlaceList({
      nearby: [toilet(3, 900), toilet(1, 50), toilet(2, 400)],
      problem: null,
    })
    expect(rows.slice(2).map((row) => row.label)).toEqual(['Toilet 1', 'Toilet 2', 'Toilet 3'])
    expect(
      rows.slice(2).map((row) => (row.kind === 'location' ? row.distanceMeters : null)),
    ).toEqual([50, 400, 900])
    expect(rows[2]).toMatchObject({ kind: 'location', locationId: toilet(1, 50).id })
  })

  test('shows at most 10 toilets', () => {
    const many = Array.from({ length: 14 }, (_, i) => toilet(i + 1, (14 - i) * 10))
    const { rows } = buildPlaceList({ nearby: many, problem: null })
    expect(rows).toHaveLength(12)
    expect(rows[2]?.label).toBe('Toilet 14')
  })

  test.each([
    ['no-position', /location/i],
    ['offline', /offline/i],
    ['none-nearby', /no toilets/i],
  ] as const)(
    'with the problem %s, shows only the two placeholders and a note',
    (problem, note) => {
      const list = buildPlaceList({ nearby: [], problem })
      expect(list.rows).toHaveLength(2)
      expect(list.note).toMatch(note)
    },
  )

  test('has no note when toilets were found', () => {
    expect(buildPlaceList({ nearby: [toilet(1, 50)], problem: null }).note).toBeNull()
  })
})

describe('formatDistance', () => {
  test('uses meters under a kilometer and kilometers above', () => {
    expect(formatDistance(8)).toBe('8 m')
    expect(formatDistance(120.4)).toBe('120 m')
    expect(formatDistance(999.6)).toBe('1.0 km')
    expect(formatDistance(1234)).toBe('1.2 km')
  })
})

describe('loadPlaces', () => {
  const position = { lat: 14.6, lng: 121 }

  test('asks the server for the toilets near the device', async () => {
    const fetchNearby = vi.fn(async () => ({ items: [toilet(1, 80)] }))
    const result = await loadPlaces({ getPosition: async () => position, fetchNearby })
    expect(fetchNearby).toHaveBeenCalledWith(position)
    expect(result).toEqual({ nearby: [toilet(1, 80)], problem: null })
  })

  test('does not call the server when the position is unavailable', async () => {
    const fetchNearby = vi.fn()
    const result = await loadPlaces({ getPosition: async () => null, fetchNearby })
    expect(fetchNearby).not.toHaveBeenCalled()
    expect(result).toEqual({ nearby: [], problem: 'no-position' })
  })

  test('reports offline when the server cannot be reached', async () => {
    const result = await loadPlaces({
      getPosition: async () => position,
      fetchNearby: async () => {
        throw new NetworkError()
      },
    })
    expect(result).toEqual({ nearby: [], problem: 'offline' })
  })

  test('reports when nothing is nearby', async () => {
    const result = await loadPlaces({
      getPosition: async () => position,
      fetchNearby: async () => ({ items: [] }),
    })
    expect(result).toEqual({ nearby: [], problem: 'none-nearby' })
  })

  test('treats any other server failure as offline, so logging is never blocked', async () => {
    const result = await loadPlaces({
      getPosition: async () => position,
      fetchNearby: async () => {
        throw new Error('500')
      },
    })
    expect(result.problem).toBe('offline')
  })
})
