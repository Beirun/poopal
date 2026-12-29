import {
  LIMITS,
  type ListItem,
  type LocationDetails,
  type LocationStatus,
  type MapPoint,
  type MyVote,
  type NearbyPoint,
  type SuggestionItem,
  type Role,
} from '@poopal/shared'
import { asc, eq, sql } from 'drizzle-orm'
import type { Db } from '../db/client'
import { photo } from '../db/schema'
import type { PhotoStorage } from './storage'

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

type DetailsRow = {
  id: string
  lat: number
  lng: number
  address_text: string
  has_bidet: boolean
  floor_number: number | null
  nearby: string | null
  other_details: string | null
  status: LocationStatus
  submitted_by: string | null
  created_at: Date | string
  entered_here_count: number
  viewer_has_entered: boolean
}

/**
 * Everything the details drawer shows. A pending location is visible to everyone, and a disapproved one
 * only to the person who suggested it and to admins. `viewer` is null for a signed-out caller. Admins have no personal
 * tracking, so `viewerHasEntered` is never true for them (FR-035).
 */
export async function locationDetails(
  db: Db,
  storage: Pick<PhotoStorage, 'readUrl'>,
  id: string,
  viewer: { id: string; role: Role } | null,
): Promise<LocationDetails | null> {
  const viewerId = viewer && viewer.role !== 'admin' ? viewer.id : null
  const rows = (await db.execute(sql`
    select l.id,
           ST_Y(l.geom::geometry) as lat,
           ST_X(l.geom::geometry) as lng,
           l.address_text, l.has_bidet, l.floor_number, l.nearby, l.other_details, l.status, l.submitted_by, l.created_at,
           (select count(distinct e.user_id)::int from poop_entry e where e.location_id = l.id and e.deleted_at is null) as entered_here_count,
           (${viewerId}::text is not null and exists (
             select 1 from poop_entry e where e.location_id = l.id and e.deleted_at is null and e.user_id = ${viewerId}::text
           )) as viewer_has_entered
    from toilet_location l
    where l.id = ${id}
  `)) as unknown as DetailsRow[]
  const row = rows[0]
  if (!row) return null
  // Anyone may open a pending suggestion, since the list shows it to everyone (FR-049). A disapproved one
  // stays with its submitter and admins.
  const visible =
    row.status === 'approved' ||
    viewer?.role === 'admin' ||
    row.status === 'pending' ||
    (viewer !== null && row.submitted_by === viewer.id)
  if (!visible) return null

  const photoRows = await db
    .select({ id: photo.id, storageKey: photo.storageKey })
    .from(photo)
    .where(eq(photo.locationId, id))
    .orderBy(asc(photo.position))
    .limit(LIMITS.photosPerLocation)
  const photos = await Promise.all(
    photoRows.map(async (p) => ({ id: p.id, url: await storage.readUrl(p.storageKey) })),
  )

  return {
    id: row.id,
    lat: Number(row.lat),
    lng: Number(row.lng),
    addressText: row.address_text,
    hasBidet: row.has_bidet,
    floorNumber: row.floor_number,
    nearby: row.nearby,
    otherDetails: row.other_details,
    status: row.status,
    photos,
    enteredHereCount: row.entered_here_count,
    viewerHasEntered: row.viewer_has_entered,
    createdAt: new Date(row.created_at).toISOString(),
  }
}

/**
 * Approved toilets whose text matches a search, best match first. Matching uses trigrams, so a small
 * misspelling still finds the toilet. Pending and disapproved suggestions are never searched.
 */
export async function searchApproved(db: Db, query: string, limit: number): Promise<MapPoint[]> {
  const rows = (await db.execute(sql`
    select id, ST_Y(geom::geometry) as lat, ST_X(geom::geometry) as lng, address_text,
           word_similarity(${query}, address_text) as score
    from toilet_location
    where status = 'approved'
      and (address_text ilike ${'%' + query.replace(/[%_\\]/g, '\\$&') + '%'} or ${query} <% address_text)
    order by (address_text ilike ${'%' + query.replace(/[%_\\]/g, '\\$&') + '%'}) desc, score desc, address_text
    limit ${limit}
  `)) as unknown as PointRow[]
  return rows.map((row) => ({
    id: row.id,
    lat: Number(row.lat),
    lng: Number(row.lng),
    addressText: row.address_text,
  }))
}

/** Where the next page of the list starts: the rank group, then the creation time and id of the last row. */
interface ListCursor {
  rank: number
  createdAt: string
  id: string
}

const CURSOR_PATTERN = {
  createdAt: /^\d{4}-\d{2}-\d{2}[ T][\d:.]+(?:Z|[+-]\d{2}(?::?\d{2})?)$/,
  id: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
}

export const encodeListCursor = (cursor: ListCursor): string =>
  Buffer.from(JSON.stringify(cursor)).toString('base64url')

/** Reads a cursor the list handed out. Anything else, including a hand-made one, is null. */
export function decodeListCursor(text: string): ListCursor | null {
  try {
    const value = JSON.parse(Buffer.from(text, 'base64url').toString('utf8')) as Partial<ListCursor>
    if (
      (value.rank !== 0 && value.rank !== 1) ||
      typeof value.createdAt !== 'string' ||
      !CURSOR_PATTERN.createdAt.test(value.createdAt) ||
      typeof value.id !== 'string' ||
      !CURSOR_PATTERN.id.test(value.id)
    )
      return null
    return { rank: value.rank, createdAt: value.createdAt, id: value.id }
  } catch {
    return null
  }
}

type ListRow = {
  id: string
  address_text: string
  status: LocationStatus
  lat: number
  lng: number
  rank: number
  created: string
  vote_count: number
  my_vote: number | null
  is_own: boolean
}

/** The stored vote (1 or -1) as the app shows it. */
export const voteName = (value: number | null | undefined): MyVote =>
  value === 1 ? 'up' : value === -1 ? 'down' : null

/**
 * What the User Suggested Locations list shows (FR-049): every pending suggestion, for everyone, newest first.
 * Each row carries its vote count, the viewer's own vote, and whether the viewer suggested it. Newest first inside each group, and the cursor is a
 * position, not an offset, so rows added while the user pages do not repeat or hide a row.
 */
export async function listLocations(
  db: Db,
  viewer: { id: string; role: Role } | null,
  page: { cursor: ListCursor | null; limit: number },
): Promise<{ items: ListItem[]; nextCursor: string | null }> {
  const viewerId = viewer?.id ?? null
  const after = page.cursor
    ? sql`where rank > ${page.cursor.rank}
        or (rank = ${page.cursor.rank} and (created_at < ${page.cursor.createdAt}::timestamptz
          or (created_at = ${page.cursor.createdAt}::timestamptz and id < ${page.cursor.id}::uuid)))`
    : sql``
  const rows = (await db.execute(sql`
    select visible.id, address_text, status, lat, lng, rank, created_at::text as created, is_own,
           coalesce((select sum(v.value) from location_vote v where v.location_id = visible.id), 0)::int
             as vote_count,
           (select v.value from location_vote v
             where v.location_id = visible.id and v.user_id = ${viewerId}::text) as my_vote
    from (
      select l.id, l.address_text, l.status, l.created_at,
             ST_Y(l.geom::geometry) as lat,
             ST_X(l.geom::geometry) as lng,
             0 as rank,
             (${viewerId}::text is not null and l.submitted_by is not distinct from ${viewerId}::text) as is_own
      from toilet_location l
      where l.status = 'pending'
    ) visible
    ${after}
    order by rank, created_at desc, id desc
    limit ${page.limit + 1}
  `)) as unknown as ListRow[]

  const shown = rows.slice(0, page.limit)
  const last = shown[shown.length - 1]
  return {
    items: shown.map((row) => ({
      id: row.id,
      addressText: row.address_text,
      status: row.status,
      lat: Number(row.lat),
      lng: Number(row.lng),
      voteCount: Number(row.vote_count),
      myVote: voteName(row.my_vote === null ? null : Number(row.my_vote)),
      isOwn: row.is_own === true,
    })),
    nextCursor:
      rows.length > page.limit && last
        ? encodeListCursor({ rank: last.rank, createdAt: last.created, id: last.id })
        : null,
  }
}

type SuggestionRow = {
  id: string
  address_text: string
  status: LocationStatus
  lat: number
  lng: number
  created_at: Date | string
}

/** Every suggestion this user made, in any status, newest first, for Suggestion History (FR-052e). */
export async function mySuggestions(db: Db, userId: string): Promise<SuggestionItem[]> {
  const rows = (await db.execute(sql`
    select id, address_text, status, ST_Y(geom::geometry) as lat, ST_X(geom::geometry) as lng, created_at
    from toilet_location
    where submitted_by = ${userId}
    order by created_at desc, id desc
    limit 1000
  `)) as unknown as SuggestionRow[]
  return rows.map((row) => ({
    id: row.id,
    addressText: row.address_text,
    status: row.status,
    lat: Number(row.lat),
    lng: Number(row.lng),
    createdAt: new Date(row.created_at).toISOString(),
  }))
}
