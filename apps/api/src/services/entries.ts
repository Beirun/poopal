import { LIMITS, type Entry, type EntryChange, type NewEntry, type PlaceKind } from '@poopal/shared'
import { and, asc, eq, gt, sql } from 'drizzle-orm'
import type { Db } from '../db/client'
import { poopEntry, toiletLocation } from '../db/schema'
import { AppError } from '../lib/errors'
import { publishEvent } from './realtime'

type Row = typeof poopEntry.$inferSelect

const toEntry = (row: Row): Entry => ({
  id: row.id,
  loggedAt: row.loggedAt.toISOString(),
  placeKind: row.placeKind as PlaceKind,
  locationId: row.locationId,
})

/**
 * Saves an entry the device made. Sending the same id again changes nothing, so a retry after a lost
 * answer is safe. A deleted entry is not brought back (data-model.md poop_entry.deleted_at).
 */
export async function createEntry(
  db: Db,
  userId: string,
  id: string,
  input: NewEntry,
  now: Date,
): Promise<{ created: boolean; entry: Entry }> {
  const loggedAt = new Date(input.loggedAt)
  // data-model.md poop_entry.logged_at: not more than 5 minutes ahead.
  if (loggedAt.getTime() > now.getTime() + LIMITS.entryFutureSkewMs) {
    throw new AppError('validation_failed', 'The time of the entry is in the future')
  }
  if (input.placeKind === 'location') {
    // data-model.md poop_entry.location_id: it must be an approved location.
    const [location] = await db
      .select({ status: toiletLocation.status })
      .from(toiletLocation)
      .where(eq(toiletLocation.id, input.locationId ?? ''))
    if (location?.status !== 'approved')
      throw new AppError('validation_failed', 'That toilet is not available')
  }

  return db.transaction(async (tx) => {
    const inserted = await tx
      .insert(poopEntry)
      .values({
        id,
        userId,
        loggedAt,
        placeKind: input.placeKind,
        locationId: input.placeKind === 'location' ? (input.locationId ?? null) : null,
      })
      .onConflictDoNothing({ target: poopEntry.id })
      .returning()
    const row = inserted[0]
    if (row) {
      await publishEvent(tx, {
        type: 'entries.changed',
        data: { seq: row.changeSeq },
        to: { userIds: [userId] },
      })
      return { created: true, entry: toEntry(row) }
    }
    const [existing] = await tx.select().from(poopEntry).where(eq(poopEntry.id, id))
    if (!existing || existing.userId !== userId)
      throw new AppError('validation_failed', 'That entry id is already in use')
    return { created: false, entry: toEntry(existing) }
  })
}

/** Marks the caller's entry deleted. Repeating it, or deleting something that is not theirs, does nothing. */
export async function deleteEntry(db: Db, userId: string, id: string, now: Date): Promise<void> {
  await db.transaction(async (tx) => {
    const [row] = await tx
      .update(poopEntry)
      .set({ deletedAt: now, changeSeq: sql`nextval('entry_change_seq')` })
      .where(
        and(
          eq(poopEntry.id, id),
          eq(poopEntry.userId, userId),
          sql`${poopEntry.deletedAt} is null`,
        ),
      )
      .returning({ changeSeq: poopEntry.changeSeq })
    if (row)
      await publishEvent(tx, {
        type: 'entries.changed',
        data: { seq: row.changeSeq },
        to: { userIds: [userId] },
      })
  })
}

/** What changed for this user after a cursor: creations and deletions, oldest first. */
export async function entryChanges(db: Db, userId: string, since: number, limit: number) {
  const rows = await db
    .select()
    .from(poopEntry)
    .where(and(eq(poopEntry.userId, userId), gt(poopEntry.changeSeq, since)))
    .orderBy(asc(poopEntry.changeSeq))
    .limit(limit + 1)
  const page = rows.slice(0, limit)
  const items: EntryChange[] = page.map((row) =>
    row.deletedAt
      ? { id: row.id, seq: row.changeSeq, deleted: true }
      : { id: row.id, seq: row.changeSeq, deleted: false, entry: toEntry(row) },
  )
  return { items, cursor: page.at(-1)?.changeSeq ?? since, hasMore: rows.length > limit }
}
