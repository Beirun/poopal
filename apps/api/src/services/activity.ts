// Which days a signed-in user used the app (FR-066). One row per user per UTC day, so a repeat the same day
// changes nothing, and the analytics can count different users per period.
import { sql } from 'drizzle-orm'
import type { Db } from '../db/client'
import { AppError } from '../lib/errors'

const DAY_MS = 86_400_000
/** A phone's clock may be a little ahead of the server's. */
export const CLOCK_SKEW_MS = 5 * 60_000
/** An offline phone may report a day that is up to a week old. */
export const MAX_AGE_MS = 7 * DAY_MS

/**
 * Records that the user was active at `occurredAt`. A time in the future (beyond a few minutes of clock
 * difference) or more than 7 days old is refused, so a wrong clock cannot invent or rewrite history.
 */
export async function recordActivity(db: Db, userId: string, occurredAt: Date, now: Date) {
  const time = occurredAt.getTime()
  if (Number.isNaN(time)) throw new AppError('validation_failed', 'That is not a valid time')
  if (time > now.getTime() + CLOCK_SKEW_MS)
    throw new AppError('validation_failed', 'That time is in the future')
  if (time < now.getTime() - MAX_AGE_MS)
    throw new AppError('validation_failed', 'That time is more than 7 days ago')
  const day = occurredAt.toISOString().slice(0, 10)
  await db.execute(sql`
    insert into activity_record (user_id, day) values (${userId}, ${day}::date)
    on conflict (user_id, day) do nothing
  `)
}
