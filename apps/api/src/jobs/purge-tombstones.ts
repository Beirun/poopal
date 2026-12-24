import { LIMITS } from '@poopal/shared'
import { lt } from 'drizzle-orm'
import type { Db } from '../db/client'
import { poopEntry } from '../db/schema'

/**
 * Removes entries that were deleted more than 30 days ago (data-model.md poop_entry.deleted_at). By then
 * every device has had time to learn about the delete. Returns how many rows went.
 */
export async function purgeTombstones(db: Db, now: Date): Promise<number> {
  const cutoff = new Date(now.getTime() - LIMITS.tombstoneRetentionDays * 86_400_000)
  const removed = await db
    .delete(poopEntry)
    .where(lt(poopEntry.deletedAt, cutoff))
    .returning({ id: poopEntry.id })
  return removed.length
}
