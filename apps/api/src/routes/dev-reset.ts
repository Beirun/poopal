// Development only. Browser tests call this to put the suggestions back to the seeded state, so each run
// starts clean without needing database access. It is never mounted in production (see app.ts).
import { Hono } from 'hono'
import { sql } from 'drizzle-orm'
import { db } from '../db/client'
import { SEED_LOCATIONS, SEED_PENDING } from '../../seed/locations'

export function devResetRoutes() {
  return new Hono().post('/dev/reset-suggestions', async (c) => {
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
    return c.json({ removed })
  })
}
