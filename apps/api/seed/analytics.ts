// Demo usage history for the admin analytics: accounts created over the past 14 months, with activity on
// many of the days since each one joined. These accounts exist only to give the charts a shape; nobody can
// sign in as them, because they have no password. Safe to run again: the dates are recalculated from today.
import { sql } from 'drizzle-orm'
import type { Db } from '../src/db/client'

export const DEMO_USERS = 36
const HISTORY_DAYS = 420
const DAY_MS = 86_400_000

/** A repeatable number from 0 to 1, so the same account is active on the same days every run. */
function chance(a: number, b: number): number {
  let h = (a * 374761393 + b * 668265263) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

export async function seedAnalytics(db: Db, now: Date = new Date()) {
  const today = Math.floor(now.getTime() / DAY_MS) * DAY_MS
  for (let n = 1; n <= DEMO_USERS; n += 1) {
    // Few accounts early on and more lately, so the running total curves upward.
    const ago = Math.round(HISTORY_DAYS * (1 - Math.pow(n / DEMO_USERS, 0.7)))
    const joined = today - ago * DAY_MS + Math.floor(chance(n, 1) * 20) * 3_600_000
    const id = `demo-user-${String(n).padStart(2, '0')}`
    await db.execute(sql`
      insert into "user" (id, name, email, email_verified, role, created_at, updated_at)
      values (${id}, ${`Demo User ${n}`}, ${`demo-${String(n).padStart(2, '0')}@poopal.test`}, true, 'user',
              ${new Date(Math.min(joined, now.getTime() - 60_000)).toISOString()}::timestamp, now())
      on conflict (id) do update set created_at = excluded.created_at
    `)
    // Dates move with today, so old activity is cleared and written again.
    await db.execute(sql`delete from activity_record where user_id = ${id}`)
    const first = Math.floor(joined / DAY_MS) * DAY_MS
    for (let day = first, k = 0; day <= today; day += DAY_MS, k += 1) {
      // Newer accounts and recent days are more active, which gives the bar chart some shape.
      const weight = 0.25 + 0.5 * (1 - (today - day) / (HISTORY_DAYS * DAY_MS))
      if (chance(n, k + 7) < weight * 0.6)
        await db.execute(sql`
          insert into activity_record (user_id, day) values (${id}, ${new Date(day).toISOString().slice(0, 10)}::date)
          on conflict do nothing
        `)
    }
  }
}
