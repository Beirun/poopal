// Tells the server that the signed-in user was active today (FR-066). The server keeps one record per user
// per UTC day, and this file sends at most one ping a day. When the phone has no network, the ping is kept
// in `activity_outbox` with the time it happened and sent when the network returns, so the right day is
// counted. Only a time is sent: no place, no entry, nothing about what the user did.
import { ApiError, NetworkError } from './api-client'
import type { Clock } from './clock'
import type { SqlExecutor } from './local-db/executor'
import { getMeta, setMeta } from './local-db/sync-repo'
import type { NetworkMonitor } from './network'

export interface ActivityDeps {
  db: SqlExecutor
  api: { post<T>(path: string, body?: unknown): Promise<T> }
  /** The signed-in user's id, or null when signed out. */
  owner: () => string | null
  clock: Clock
  network: Pick<NetworkMonitor, 'isOnline' | 'subscribe'>
  /** Tells when the app is shown or hidden. */
  visibility: { subscribe(listener: (visible: boolean) => void): () => void }
}

const KEEP_SENT_MS = 14 * 86_400_000
const OWNER_KEY = 'activity_owner'
const sentKey = (owner: string) => `activity_sent:${owner}`

/** The app's page visibility, as a stream of "shown" and "hidden". */
export const pageVisibility = {
  subscribe(listener: (visible: boolean) => void) {
    const onChange = () => listener(document.visibilityState === 'visible')
    document.addEventListener('visibilitychange', onChange)
    return () => document.removeEventListener('visibilitychange', onChange)
  },
}

export function createActivity(deps: ActivityDeps) {
  let queue: Promise<unknown> = Promise.resolve()
  /** One at a time, so a ping and a resend never send the same day twice. */
  const serial = <T>(task: () => Promise<T>): Promise<T> => {
    const next = queue.then(task, task)
    queue = next.catch(() => undefined)
    return next
  }

  /**
   * The outbox has no owner column, so it belongs to whoever used the app last. When another person signs in,
   * what was kept for the one before is dropped, never sent under the new account.
   */
  async function adopt(owner: string) {
    const previous = await getMeta(deps.db, OWNER_KEY)
    if (previous === owner) return
    if (previous !== null) await deps.db.execute('delete from activity_outbox')
    await setMeta(deps.db, OWNER_KEY, owner)
  }

  async function sendKept(owner: string) {
    if (!deps.network.isOnline()) return
    const rows = await deps.db.select<{ day: string; occurred_at: string }>(
      'select day, occurred_at from activity_outbox where sent = 0 order by day',
    )
    for (const row of rows) {
      try {
        await deps.api.post('/v1/activity', { occurredAt: row.occurred_at })
      } catch (error) {
        if (error instanceof NetworkError) return
        // Signed out on the server: keep it for the next sign-in.
        if (error instanceof ApiError && error.status === 401) return
        // The server had a problem, or something else went wrong: try again later.
        if (!(error instanceof ApiError) || error.status >= 500) return
        // Refused for its time (too old or in the future): it can never be accepted, so stop trying.
      }
      await deps.db.execute('update activity_outbox set sent = 1 where day = ?', [row.day])
      const done = await getMeta(deps.db, sentKey(owner))
      if (done === null || row.day > done) await setMeta(deps.db, sentKey(owner), row.day)
    }
  }

  /** Sends what was kept. Does nothing when signed out or offline. */
  function flush() {
    return serial(async () => {
      const owner = deps.owner()
      if (!owner) return
      await adopt(owner)
      await sendKept(owner)
    })
  }

  /** The user opened the app, came back to it, or signed in. At most one send a day for each person. */
  function ping() {
    return serial(async () => {
      const owner = deps.owner()
      if (!owner) return
      await adopt(owner)
      const now = deps.clock.now()
      const day = now.toISOString().slice(0, 10)
      await deps.db.execute('delete from activity_outbox where sent = 1 and occurred_at < ?', [
        new Date(now.getTime() - KEEP_SENT_MS).toISOString(),
      ])
      const done = await getMeta(deps.db, sentKey(owner))
      if (done === null || done < day) {
        await deps.db.execute(
          'insert into activity_outbox (day, occurred_at, sent) values (?, ?, 0) on conflict(day) do nothing',
          [day, now.toISOString()],
        )
      }
      await sendKept(owner)
    })
  }

  /** Pings now (the app opened, or someone signed in), and again on each return and each reconnect. */
  function start() {
    void ping()
    const offVisible = deps.visibility.subscribe((visible) => {
      if (visible) void ping()
    })
    const offNetwork = deps.network.subscribe((online) => {
      if (online) void flush()
    })
    return () => {
      offVisible()
      offNetwork()
    }
  }

  return { ping, flush, start }
}

export type Activity = ReturnType<typeof createActivity>
