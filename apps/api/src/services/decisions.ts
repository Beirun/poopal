// An admin approves or disapproves a pending suggestion (FR-054 to FR-057). One conditional update decides
// who wins: it changes the row only while it is still pending, so two admins at once cannot both succeed.
import { LIMITS, type LocationDetails } from '@poopal/shared'
import { sql } from 'drizzle-orm'
import type { Db } from '../db/client'
import { AppError } from '../lib/errors'
import { locationDetails } from './locations'
import { publishEvent } from './realtime'
import type { PhotoStorage } from './storage'

export type Decision = 'approve' | 'disapprove'

type Decided = {
  id: string
  address_text: string
  submitted_by: string | null
  decided_at: Date | string
  lat: number
  lng: number
}

/**
 * Applies a decision and announces it in the same transaction, so nobody hears about a decision that was
 * rolled back. Throws `not_found` for an unknown location and `already_decided` when it is no longer pending.
 */
export async function decideLocation(
  db: Db,
  storage: Pick<PhotoStorage, 'readUrl'>,
  admin: { id: string },
  id: string,
  decision: Decision,
): Promise<LocationDetails> {
  const status = decision === 'approve' ? 'approved' : 'disapproved'
  await db.transaction(async (tx) => {
    const rows = (await tx.execute(sql`
      update toilet_location
      set status = ${status}, decided_by = ${admin.id}, decided_at = now()
      where id = ${id}::uuid and status = 'pending'
      returning id, address_text, submitted_by, decided_at,
                ST_Y(geom::geometry) as lat, ST_X(geom::geometry) as lng
    `)) as unknown as Decided[]
    const row = rows[0]
    if (!row) {
      const exists = (await tx.execute(
        sql`select 1 from toilet_location where id = ${id}::uuid`,
      )) as unknown as unknown[]
      if (exists.length === 0) throw new AppError('not_found', 'That suggestion does not exist')
      throw new AppError('already_decided', 'Another admin already decided this one')
    }

    // The admins' review lists and the submitter's own list change their status.
    await publishEvent(tx, {
      type: 'location.decided',
      data: { id: row.id, status, decidedAt: new Date(row.decided_at).toISOString() },
      // Every list shows pending suggestions, signed out included, so a decision changes all of them (FR-049).
      to: { public: true },
    })
    // Everyone's map gains an approved toilet. A disapproved one is never announced publicly.
    if (status === 'approved')
      await publishEvent(tx, {
        type: 'location.approved',
        data: {
          id: row.id,
          lat: Number(row.lat),
          lng: Number(row.lng),
          addressText: row.address_text,
        },
        to: { public: true },
      })
    // One fewer waiting, so the submitter's add button can come back (FR-038).
    if (row.submitted_by) {
      const [left] = (await tx.execute(sql`
        select count(*)::int as pending from toilet_location
        where submitted_by = ${row.submitted_by} and status = 'pending'
      `)) as unknown as { pending: number }[]
      await publishEvent(tx, {
        type: 'quota.changed',
        data: { pending: left?.pending ?? 0, limit: LIMITS.suggestionPending },
        to: { userIds: [row.submitted_by] },
      })
    }
  })

  const found = await locationDetails(db, storage, id, { id: admin.id, role: 'admin' })
  if (!found) throw new AppError('not_found', 'That suggestion does not exist')
  return found
}
