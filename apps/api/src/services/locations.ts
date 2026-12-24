import type { NearbyPoint } from '@poopal/shared'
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
