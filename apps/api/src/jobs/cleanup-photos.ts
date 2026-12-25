import { and, eq, isNull, lt } from 'drizzle-orm'
import type { Db } from '../db/client'
import { photo } from '../db/schema'
import { logger } from '../lib/logger'
import type { PhotoStorage } from '../services/storage'

const DAY_MS = 86_400_000

/**
 * Removes uploads that were never attached to a location once they are a day old, together with their
 * stored files (research.md section 3.6). Returns how many were removed.
 *
 * Each upload is handled on its own: the stored file goes first, and the row only after that worked, so a
 * failure leaves the row behind and the next run tries again.
 */
export async function removeStaleUploads(
  db: Db,
  storage: Pick<PhotoStorage, 'remove'>,
  now: Date,
): Promise<number> {
  const cutoff = new Date(now.getTime() - DAY_MS)
  const stale = await db
    .select({ id: photo.id, storageKey: photo.storageKey })
    .from(photo)
    .where(and(isNull(photo.locationId), lt(photo.createdAt, cutoff)))

  let removed = 0
  for (const upload of stale) {
    try {
      await storage.remove(upload.storageKey)
    } catch (error) {
      logger.warn({ err: error, key: upload.storageKey }, 'could not remove a stale upload')
      continue
    }
    // Only this upload, and only if it is still unattached, in case it was used while this ran.
    const deleted = await db
      .delete(photo)
      .where(and(eq(photo.id, upload.id), isNull(photo.locationId)))
      .returning({ id: photo.id })
    removed += deleted.length
  }
  return removed
}
