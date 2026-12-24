// Development only. Browser tests use these to put the suggestions back to the seeded state, so each run
// starts clean without needing database access, and to decide a suggestion the way an admin would. They are
// never mounted in production (see app.ts).
import { Hono } from 'hono'
import { sql } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '../db/client'
import { AppError } from '../lib/errors'
import { publishEvent } from '../services/realtime'
import { SEED_LOCATIONS, SEED_PENDING } from '../../seed/locations'

export function devResetRoutes() {
  return new Hono()
    .post('/dev/decide-suggestion', async (c) => {
      const body = (await c.req.json().catch(() => null)) as {
        id?: unknown
        status?: unknown
      } | null
      const status = body?.status
      if (
        !z.uuid().safeParse(body?.id).success ||
        (status !== 'approved' && status !== 'disapproved')
      )
        throw new AppError(
          'validation_failed',
          'Send an id and a status of approved or disapproved',
        )
      const id = body!.id as string
      const decided = await db.transaction(async (tx) => {
        const rows = (await tx.execute(sql`
          update toilet_location
          set status = ${status}, decided_at = now()
          where id = ${id}::uuid
          returning id, address_text, submitted_by, decided_at,
                    ST_Y(geom::geometry) as lat, ST_X(geom::geometry) as lng
        `)) as unknown as {
          id: string
          address_text: string
          submitted_by: string | null
          decided_at: Date | string
          lat: number
          lng: number
        }[]
        const row = rows[0]
        if (!row) return null
        // The same two events a real decision sends (contracts/realtime-events.md).
        await publishEvent(tx, {
          type: 'location.decided',
          data: { id: row.id, status, decidedAt: new Date(row.decided_at).toISOString() },
          to: { admins: true, userIds: row.submitted_by ? [row.submitted_by] : [] },
        })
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
        return row
      })
      if (!decided) throw new AppError('not_found', 'No such suggestion')
      return c.json({ id, status })
    })
    .post('/dev/reset-suggestions', async (c) => {
      // Seeded toilets keep their fixed ids. Everything else a test added is removed, with its pictures.
      const keep = [...SEED_LOCATIONS, ...SEED_PENDING].map((l) => l.id)
      const removed = await db.transaction(async (tx) => {
        const ids = sql.join(
          keep.map((id) => sql`${id}::uuid`),
          sql`, `,
        )
        // Entries logged at a toilet that is about to go would block its removal, so they go first.
        await tx.execute(
          sql`delete from poop_entry where location_id is not null and location_id not in (${ids})`,
        )
        const gone = (await tx.execute(sql`
        delete from toilet_location where id not in (${ids}) returning id
      `)) as unknown as { id: string }[]
        return gone.length
      })
      // A test may have decided a seeded suggestion. Put every seeded one back where the seed left it.
      const pendingIds = sql.join(
        SEED_PENDING.map((l) => sql`${l.id}::uuid`),
        sql`, `,
      )
      await db.execute(
        sql`update toilet_location set status = 'pending', decided_at = null where id in (${pendingIds})`,
      )
      return c.json({ removed })
    })
}
