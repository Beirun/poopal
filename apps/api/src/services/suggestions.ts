// Suggesting a toilet (FR-038, FR-044 to FR-046). The 5-pending limit is checked on the server, inside one
// transaction that holds a lock for the user, so two requests at once cannot both slip past it.
import { LIMITS, type LocationDetails, type NewLocation, type Role } from '@poopal/shared'
import { and, count, eq, sql } from 'drizzle-orm'
import type { Db } from '../db/client'
import { locationVote, photo, toiletLocation } from '../db/schema'
import { AppError } from '../lib/errors'
import { coordinateName, type Geocoder } from './geocoder'
import { locationDetails } from './locations'
import { publishEvent } from './realtime'
import type { PhotoStorage } from './storage'

export interface Suggester {
  id: string
  role: Role
}

/** How many suggestions this user has waiting for review. */
export async function pendingCount(db: Pick<Db, 'select'>, userId: string): Promise<number> {
  const rows = await db
    .select({ pending: count() })
    .from(toiletLocation)
    .where(and(eq(toiletLocation.submittedBy, userId), eq(toiletLocation.status, 'pending')))
  return rows[0]?.pending ?? 0
}

/**
 * Saves a suggestion. A regular user's is pending, and an admin's is approved on the spot with the admin
 * recorded as the decider. A regular user at the limit gets `suggestion_limit_reached`.
 */
export async function suggestLocation(
  db: Db,
  deps: { geocoder: Pick<Geocoder, 'nameFor'>; storage: Pick<PhotoStorage, 'readUrl' | 'stat'> },
  user: Suggester,
  input: NewLocation,
  now: Date,
): Promise<LocationDetails> {
  const isAdmin = user.role === 'admin'
  // The lookup can be slow, so it runs before the lock is taken.
  const addressText =
    (await deps.geocoder.nameFor(input.lat, input.lng)).trim() ||
    coordinateName(input.lat, input.lng)
  // Before anything is saved, make sure every photo really is in storage.
  await checkPhotosStored(db, deps.storage, user.id, input.photoIds)

  const id = await db.transaction(async (tx) => {
    // One lock per user: a second request from the same person waits here until the first has finished.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${'suggest:' + user.id}))`)

    if (!isAdmin) {
      const pending = await pendingCount(tx, user.id)
      if (pending >= LIMITS.suggestionPending) {
        throw new AppError(
          'suggestion_limit_reached',
          `You can have ${LIMITS.suggestionPending} suggestions waiting for review`,
          {
            pending,
            limit: LIMITS.suggestionPending,
          },
        )
      }
    }

    const [created] = await tx
      .insert(toiletLocation)
      .values({
        geom: sql`ST_SetSRID(ST_MakePoint(${input.lng}, ${input.lat}), 4326)::geography` as unknown as string,
        addressText,
        hasBidet: input.hasBidet,
        floorNumber: input.floorNumber ?? null,
        nearby: input.nearby ?? null,
        otherDetails: input.otherDetails ?? null,
        status: isAdmin ? 'approved' : 'pending',
        submittedBy: user.id,
        decidedBy: isAdmin ? user.id : null,
        decidedAt: isAdmin ? now : null,
      })
      .returning({ id: toiletLocation.id })
    const locationId = created!.id

    await attachPhotos(tx, locationId, user.id, input.photoIds)
    // A regular user's suggestion starts with their own upvote (FR-045, FR-052a). Admins do not vote.
    if (!isAdmin) await tx.insert(locationVote).values({ locationId, userId: user.id, value: 1 })
    await announce(tx, {
      locationId,
      addressText,
      input,
      isAdmin,
      userId: user.id,
      pendingAfter: isAdmin ? 0 : await pendingCount(tx, user.id),
    })
    return locationId
  })

  const saved = await locationDetails(db, deps.storage, id, user)
  if (!saved) throw new Error('A suggestion that was just saved could not be read back')
  return saved
}

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

/**
 * Each photo must really be in storage, with the type and size the ticket promised. A photo that was
 * ticketed but never uploaded, or that does not match, is refused before anything is saved.
 */
async function checkPhotosStored(
  db: Db,
  storage: Pick<PhotoStorage, 'stat'>,
  userId: string,
  photoIds: readonly string[],
) {
  if (new Set(photoIds).size !== photoIds.length)
    throw new AppError('validation_failed', 'A photo was listed twice')
  for (const photoId of photoIds) {
    const [row] = await db
      .select({
        storageKey: photo.storageKey,
        sizeBytes: photo.sizeBytes,
        contentType: photo.contentType,
      })
      .from(photo)
      .where(
        and(eq(photo.id, photoId), eq(photo.uploaderId, userId), sql`${photo.locationId} is null`),
      )
    const stored = row ? await storage.stat(row.storageKey) : null
    const sameSize = stored?.sizeBytes === row?.sizeBytes
    const sameType = !stored?.contentType || stored.contentType === row?.contentType
    if (!row || !stored || !sameSize || !sameType)
      throw new AppError('validation_failed', 'One of the photos is not available')
  }
}

/**
 * Attaches the uploaded photos to the new location, in the order given. Each photo must be the caller's
 * own, not yet attached, and a stored file (data-model.md photo.location_id, photo.position).
 */
async function attachPhotos(
  tx: Tx,
  locationId: string,
  userId: string,
  photoIds: readonly string[],
) {
  for (const [position, photoId] of photoIds.entries()) {
    const attached = await tx
      .update(photo)
      .set({ locationId, position })
      .where(
        and(eq(photo.id, photoId), eq(photo.uploaderId, userId), sql`${photo.locationId} is null`),
      )
      .returning({ id: photo.id })
    if (attached.length === 0)
      throw new AppError('validation_failed', 'One of the photos is not available')
  }
}

async function announce(
  tx: Tx,
  event: {
    locationId: string
    addressText: string
    input: NewLocation
    isAdmin: boolean
    userId: string
    pendingAfter: number
  },
) {
  const { locationId, addressText, input, isAdmin, userId, pendingAfter } = event
  const point = { id: locationId, lat: input.lat, lng: input.lng, addressText }
  if (isAdmin) {
    // An admin's toilet is on the map for everyone at once.
    await publishEvent(tx, { type: 'location.approved', data: point, to: { public: true } })
    return
  }
  // Every list shows suggestions waiting for review, signed out included, so every viewer hears of it
  // (FR-049).
  await publishEvent(tx, {
    type: 'location.submitted',
    data: { ...point, status: 'pending' },
    to: { public: true },
  })
  await publishEvent(tx, {
    type: 'quota.changed',
    data: { pending: pendingAfter, limit: LIMITS.suggestionPending },
    to: { userIds: [userId] },
  })
}
