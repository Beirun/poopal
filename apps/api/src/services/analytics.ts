// The admin figures: counts and series over the users, activity, and locations (FR-059 to FR-068). Only
// totals leave this file, never a user. All periods are UTC days, months, and years. Results are kept for
// a short while, so a busy dashboard does not run the same queries again and again.
import { sql } from 'drizzle-orm'
import type { Db } from '../db/client'
import { systemClock, type Clock } from '../lib/clock'

export type Granularity = 'day' | 'month' | 'year'
export interface SeriesPoint {
  period: string
  value: number
}
export interface Series {
  granularity: Granularity
  points: SeriesPoint[]
}
export interface Summary {
  activeUsersToday: number
  newUsersToday: number
  totalLocations: number
  pendingLocations: number
  asOf: string
}

export interface AnalyticsOptions {
  clock?: Clock
  /** How long the four counts are kept. Must stay well under a minute (FR-068). */
  summaryTtlMs?: number
  /** How long the charts' series are kept. */
  seriesTtlMs?: number
}

const DAYS = 30
const MONTHS = 12

interface Period {
  label: string
  start: Date
  stop: Date
}

const utc = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d))
const pad = (n: number) => String(n).padStart(2, '0')

/** The periods a chart covers, oldest first. Years start at `firstYear`. */
export function periodsFor(granularity: Granularity, now: Date, firstYear: number): Period[] {
  const y = now.getUTCFullYear()
  const m = now.getUTCMonth()
  const d = now.getUTCDate()
  if (granularity === 'day')
    return Array.from({ length: DAYS }, (_, i) => {
      const start = utc(y, m, d - (DAYS - 1 - i))
      return {
        label: start.toISOString().slice(0, 10),
        start,
        stop: utc(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate() + 1),
      }
    })
  if (granularity === 'month')
    return Array.from({ length: MONTHS }, (_, i) => {
      const start = utc(y, m - (MONTHS - 1 - i), 1)
      return {
        label: `${start.getUTCFullYear()}-${pad(start.getUTCMonth() + 1)}`,
        start,
        stop: utc(start.getUTCFullYear(), start.getUTCMonth() + 1, 1),
      }
    })
  const from = Math.min(firstYear, y)
  return Array.from({ length: y - from + 1 }, (_, i) => ({
    label: String(from + i),
    start: utc(from + i, 0, 1),
    stop: utc(from + i + 1, 0, 1),
  }))
}

export function createAnalytics(db: Db, options: AnalyticsOptions = {}) {
  const clock = options.clock ?? systemClock
  const summaryTtl = options.summaryTtlMs ?? 10_000
  const seriesTtl = options.seriesTtlMs ?? 30_000
  const kept = new Map<string, { at: number; value: unknown }>()

  async function cached<T>(key: string, ttl: number, load: () => Promise<T>): Promise<T> {
    const now = clock.now().getTime()
    const hit = kept.get(key)
    if (ttl > 0 && hit && now - hit.at < ttl && now >= hit.at) return hit.value as T
    const value = await load()
    kept.set(key, { at: now, value })
    return value
  }

  /** The year of the first account, or the current year when there are none. */
  async function firstYear(now: Date): Promise<number> {
    const [row] = (await db.execute(
      sql`select extract(year from min(created_at))::int as year from "user"`,
    )) as unknown as { year: number | null }[]
    return row?.year ?? now.getUTCFullYear()
  }

  async function series(kind: 'registered' | 'active', granularity: Granularity): Promise<Series> {
    return cached(`${kind}:${granularity}`, seriesTtl, async () => {
      const now = clock.now()
      const periods = periodsFor(granularity, now, await firstYear(now))
      const values = sql.join(
        periods.map(
          (p, i) =>
            sql`(${i}::int, ${p.start.toISOString()}::timestamp, ${p.stop.toISOString()}::timestamp)`,
        ),
        sql`, `,
      )
      const count =
        kind === 'registered'
          ? sql`(select count(*)::int from "user" u where u.created_at < p.stop)`
          : sql`(select count(distinct a.user_id)::int from activity_record a
                 where a.day >= p.start::date and a.day < p.stop::date)`
      const rows = (await db.execute(sql`
        select p.ord, ${count} as value
        from (values ${values}) as p(ord, start, stop)
        order by p.ord
      `)) as unknown as { ord: number; value: number }[]
      return {
        granularity,
        points: periods.map((p, i) => ({ period: p.label, value: Number(rows[i]?.value ?? 0) })),
      }
    })
  }

  return {
    /** The four counts for the dashboard. "Today" is the UTC day of the clock. */
    summary: (): Promise<Summary> =>
      cached('summary', summaryTtl, async () => {
        const now = clock.now()
        const today = utc(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
        const tomorrow = utc(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1)
        const [row] = (await db.execute(sql`
          select
            (select count(*)::int from activity_record where day = ${today.toISOString().slice(0, 10)}::date) as active,
            (select count(*)::int from "user"
               where created_at >= ${today.toISOString()}::timestamp
                 and created_at < ${tomorrow.toISOString()}::timestamp) as new_users,
            (select count(*)::int from toilet_location where status = 'approved') as total,
            (select count(*)::int from toilet_location where status = 'pending') as pending
        `)) as unknown as { active: number; new_users: number; total: number; pending: number }[]
        return {
          activeUsersToday: row?.active ?? 0,
          newUsersToday: row?.new_users ?? 0,
          totalLocations: row?.total ?? 0,
          pendingLocations: row?.pending ?? 0,
          asOf: now.toISOString(),
        }
      }),
    registeredUsers: (granularity: Granularity) => series('registered', granularity),
    activeUsers: (granularity: Granularity) => series('active', granularity),
  }
}

export type Analytics = ReturnType<typeof createAnalytics>
