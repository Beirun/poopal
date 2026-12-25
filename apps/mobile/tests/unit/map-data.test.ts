// @vitest-environment node
// Turning API points into map data, and keeping the search bar and viewport honest (US4 scenarios 1, 2, 9, 10).
import type { MapPoint } from '@poopal/shared'
import { describe, expect, test } from 'vitest'
import {
  boundsToBbox,
  clusterLabel,
  toFeatureCollection,
  viewportKey,
} from '../../src/features/map/map-data'

const point = (n: number, lat = 14.6, lng = 121): MapPoint => ({
  id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
  lat,
  lng,
  addressText: `Toilet ${n}`,
})

describe('toFeatureCollection', () => {
  test('makes one GeoJSON point per toilet, longitude first, carrying its id and name', () => {
    const collection = toFeatureCollection([point(1, 14.5, 120.9)])
    expect(collection.type).toBe('FeatureCollection')
    expect(collection.features).toHaveLength(1)
    expect(collection.features[0]).toMatchObject({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [120.9, 14.5] },
      properties: { id: point(1).id, addressText: 'Toilet 1' },
    })
  })

  test('is an empty collection for no toilets', () => {
    expect(toFeatureCollection([]).features).toEqual([])
  })
})

describe('clusterLabel', () => {
  test('shows the number of toilets a cluster stands for', () => {
    expect(clusterLabel(3)).toBe('3')
    expect(clusterLabel(87)).toBe('87')
  })

  test('shortens large counts so the badge stays small', () => {
    expect(clusterLabel(1000)).toBe('1k')
    expect(clusterLabel(1500)).toBe('1.5k')
    expect(clusterLabel(12_400)).toBe('12k')
  })
})

describe('boundsToBbox', () => {
  test('writes the area as minLng,minLat,maxLng,maxLat for the API', () => {
    expect(boundsToBbox({ west: 120.9, south: 14.5, east: 121.1, north: 14.7 })).toBe(
      '120.9,14.5,121.1,14.7',
    )
  })

  test('limits an area that goes past the poles or the date line, so the API accepts it', () => {
    expect(boundsToBbox({ west: -200, south: -95, east: 190, north: 95 })).toBe('-180,-90,180,90')
  })

  test('rounds to a few decimals so tiny pans do not look like new areas', () => {
    expect(
      boundsToBbox({ west: 120.9000001, south: 14.5000004, east: 121.1000009, north: 14.7000002 }),
    ).toBe('120.9,14.5,121.1,14.7')
  })
})

describe('viewportKey', () => {
  test('is the same for a tiny move and different for a real one, so the app fetches only when it must', () => {
    const a = viewportKey({ west: 120.9, south: 14.5, east: 121.1, north: 14.7 })
    expect(
      viewportKey({ west: 120.90001, south: 14.50001, east: 121.10001, north: 14.70001 }),
    ).toBe(a)
    expect(viewportKey({ west: 121.5, south: 14.5, east: 121.7, north: 14.7 })).not.toBe(a)
  })
})
