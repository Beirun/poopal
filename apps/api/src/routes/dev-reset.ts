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
    // A test may have decided a seeded suggestion. Put every seeded one back where the seed left it.
    const pendingIds = sql.join(
      SEED_PENDING.map((l) => sql`${l.id}::uuid`),
      sql`, `,
    )
    await db.execute(
      sql`update toilet_location set status = 'pending', decided_at = null, decided_by = null where id in (${pendingIds})`,
    )
    // Votes tests cast on them go too, so every test starts from each submitter's own upvote alone.
    await db.execute(sql`delete from location_vote where location_id in (${pendingIds})`)
    await db.execute(sql`
      insert into location_vote (location_id, user_id, value)
      select id, submitted_by, 1 from toilet_location
      where id in (${pendingIds}) and submitted_by is not null
    `)
    return c.json({ removed })
  })
}
