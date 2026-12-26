import type { MapPoint } from '@poopal/shared'

export interface Bounds {
  west: number
  south: number
  east: number
  north: number
}

export interface ToiletProperties {
  id: string
  addressText: string
}

/** The toilets as GeoJSON, which the map's clustering reads. GeoJSON is longitude first. */
export function toFeatureCollection(
  points: readonly MapPoint[],
): GeoJSON.FeatureCollection<GeoJSON.Point, ToiletProperties> {
  return {
    type: 'FeatureCollection',
    features: points.map((point) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [point.lng, point.lat] },
      properties: { id: point.id, addressText: point.addressText },
    })),
  }
}

/** The number on a cluster badge. Large numbers are shortened so the badge stays small. */
export function clusterLabel(count: number): string {
  if (count < 1000) return String(count)
  const thousands = count / 1000
  return `${thousands < 10 ? Math.round(thousands * 10) / 10 : Math.round(thousands)}k`
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
const round = (value: number) => Math.round(value * 10_000) / 10_000

/**
 * The visible area written the way the API reads it: `minLng,minLat,maxLng,maxLat`. Values are kept on
 * the globe, because a map zoomed far out can report an area past the poles or the date line, and
 * rounded, so a tiny pan does not look like a new area.
 */
export function boundsToBbox(bounds: Bounds): string {
  const west = clamp(bounds.west, -180, 180)
  const east = clamp(bounds.east, -180, 180)
  const south = clamp(bounds.south, -90, 90)
  const north = clamp(bounds.north, -90, 90)
  return [west, south, east, north].map(round).join(',')
}

/** Two areas with the same key need only one request. The key is coarser than the area itself. */
export function viewportKey(bounds: Bounds): string {
  const step = (value: number) => Math.round(value * 100) / 100
  return [bounds.west, bounds.south, bounds.east, bounds.north].map(step).join(',')
}

/** Where the map should go: a point at a zoom, or an area to fit on screen (FR-036). */
export interface MapTarget {
  lat: number
  lng: number
  zoom?: number
  bounds?: { south: number; west: number; north: number; east: number }
  /** Keep the current zoom, only move. */
  keepZoom?: boolean
  /** Put the point in the middle of the half of the map above the details drawer (FR-033). */
  aboveDrawer?: boolean
}

/** Street level. A search result or a tapped toilet is never shown closer than this (FR-036). */
export const STREET_ZOOM = 16
