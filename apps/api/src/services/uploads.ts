// Photo uploads in two steps. The app asks for a ticket, then uploads straight to storage, then names the
// photo when it suggests a toilet. This file handles the ticket. Attaching is in suggestions.ts.
import { PHOTO_CONTENT_TYPES, LIMITS } from '@poopal/shared'
import type { Db } from '../db/client'
import { photo } from '../db/schema'
import type { PhotoStorage } from './storage'

const EXTENSIONS: Record<(typeof PHOTO_CONTENT_TYPES)[number], string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
}

/**
 * Records an upload that has not been attached to a location yet, and signs the address to upload it to.
 * The record is kept so unused uploads can be cleaned up later (data-model.md photo.location_id).
 */
export async function createUploadTicket(
  db: Db,
  storage: Pick<PhotoStorage, 'uploadTicket'>,
  userId: string,
  input: { contentType: (typeof PHOTO_CONTENT_TYPES)[number]; sizeBytes: number },
) {
  const storageKey = `photos/${crypto.randomUUID()}.${EXTENSIONS[input.contentType]}`
  const [created] = await db
    .insert(photo)
    .values({
      uploaderId: userId,
      storageKey,
      contentType: input.contentType,
      sizeBytes: input.sizeBytes,
    })
    .returning({ id: photo.id })
  const ticket = await storage.uploadTicket(storageKey, input.contentType, input.sizeBytes)
  return { photoId: created!.id, uploadUrl: ticket.uploadUrl, headers: ticket.headers }
}

export const MAX_PHOTO_BYTES = LIMITS.photoMaxBytes
