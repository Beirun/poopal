import type { MapPoint, NearbyPoint } from '@poopal/shared'
import { sql } from 'drizzle-orm'
import type { Db } from '../db/client'

type Row = { id: string; lat: number; lng: number; address_text: string; distance: number }

/**
 * The nearest approved toilets to a point, nearest first. This is a read-only query: the position the
 * caller sends is used for the ordering and is not stored anywhere.
 */
export async function nearestApproved(
  db: Db,
  point: { lat: number; lng: number },
  limit: number,
): Promise<NearbyPoint[]> {
  const origin = sql`ST_SetSRID(ST_MakePoint(${point.lng}, ${point.lat}), 4326)::geography`
  const rows = (await db.execute(sql`
    select id,
           ST_Y(geom::geometry) as lat,
           ST_X(geom::geometry) as lng,
           address_text,
           ST_Distance(geom, ${origin}) as distance
    from toilet_location
    where status = 'approved'
    order by geom <-> ${origin}
    limit ${limit}
  `)) as unknown as Row[]
  return rows.map((row) => ({
    id: row.id,
    lat: Number(row.lat),
    lng: Number(row.lng),
    addressText: row.address_text,
    distanceMeters: Number(row.distance),
  }))
}

export interface BoundingBox {
  minLng: number
  minLat: number
  maxLng: number
  maxLat: number
}

type PointRow = { id: string; lat: number; lng: number; address_text: string }

/**
 * Parses `minLng,minLat,maxLng,maxLat`. A box whose west edge is east of its east edge crosses the date
 * line. Returns null when the text is not a usable box.
 */
export function parseBoundingBox(text: string): BoundingBox | null {
  const parts = text.split(',')
  if (parts.length !== 4) return null
  const [minLng, minLat, maxLng, maxLat] = parts.map((part) =>
    part.trim() === '' ? Number.NaN : Number(part),
  )
  if ([minLng, minLat, maxLng, maxLat].some((n) => n === undefined || !Number.isFinite(n)))
    return null
  const box = { minLng: minLng!, minLat: minLat!, maxLng: maxLng!, maxLat: maxLat! }
  const lngOk = (n: number) => n >= -180 && n <= 180
  const latOk = (n: number) => n >= -90 && n <= 90
  if (!lngOk(box.minLng) || !lngOk(box.maxLng) || !latOk(box.minLat) || !latOk(box.maxLat))
    return null
  if (box.minLat > box.maxLat) return null
  return box
}

/**
 * Approved toilets inside a map area, at most `limit` of them (FR-031). The test is planar on the
 * longitude and latitude, which is what a map viewport is.
 */
export async function approvedInBox(db: Db, box: BoundingBox, limit: number): Promise<MapPoint[]> {
  const crossesDateLine = box.minLng > box.maxLng
  const inBox = crossesDateLine
    ? sql`(ST_X(geom::geometry) >= ${box.minLng} or ST_X(geom::geometry) <= ${box.maxLng})`
    : sql`ST_X(geom::geometry) between ${box.minLng} and ${box.maxLng}`
  const rows = (await db.execute(sql`
    select id, ST_Y(geom::geometry) as lat, ST_X(geom::geometry) as lng, address_text
    from toilet_location
    where status = 'approved'
      and ST_Y(geom::geometry) between ${box.minLat} and ${box.maxLat}
      and ${inBox}
    order by id
    limit ${limit}
  `)) as unknown as PointRow[]
  return rows.map((row) => ({
    id: row.id,
    lat: Number(row.lat),
    lng: Number(row.lng),
    addressText: row.address_text,
  }))
}
