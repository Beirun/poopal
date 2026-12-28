// Live updates. A change is written, then announced with NOTIFY inside the same transaction.
// Each API instance listens once, and decides which open streams get which event.
// See contracts/realtime-events.md.
import { sql as drizzleSql, type SQL } from 'drizzle-orm'
import type postgres from 'postgres'
import { sql as defaultSql } from '../db/client'

export const CHANNEL = 'poopal_events'

export type EventType =
  | 'location.approved'
  | 'location.submitted'
  | 'location.decided'
  | 'location.voted'
  | 'quota.changed'
  | 'entries.changed'

/**
 * Who may receive an event: everyone, every signed-in account (admins included), admins, or named users.
 * Events never carry personal details, only ids, statuses, and counts.
 */
export type Recipients = {
  public?: boolean
  signedIn?: boolean
  admins?: boolean
  userIds?: string[]
}

export type RealtimeEvent = { type: EventType; data: unknown; to: Recipients }

type Sql = postgres.Sql
type DrizzleExecutor = { execute: (query: SQL) => PromiseLike<unknown> }

// PostgreSQL limits a notification payload to just under 8000 bytes.
const MAX_PAYLOAD_BYTES = 7900

/** Announce an event. Pass a Drizzle transaction to announce it only if the transaction commits. */
export async function publishEvent(
  executor: Sql | DrizzleExecutor,
  event: RealtimeEvent,
): Promise<void> {
  const payload = JSON.stringify(event)
  if (Buffer.byteLength(payload) > MAX_PAYLOAD_BYTES)
    throw new Error(`Event ${event.type} is too large to announce`)
  if ('execute' in executor) {
    await executor.execute(drizzleSql`select pg_notify(${CHANNEL}, ${payload})`)
  } else {
    await executor`select pg_notify(${CHANNEL}, ${payload})`
  }
}

export interface Subscriber {
  userId?: string
  isAdmin: boolean
  send: (message: { type: EventType; data: unknown }) => void
}

export interface Hub {
  start(): Promise<void>
  stop(): Promise<void>
  subscribe(subscriber: Subscriber): () => void
  subscriberCount(): number
}

const wants = (subscriber: Subscriber, to: Recipients) =>
  to.public === true ||
  (to.signedIn === true && subscriber.userId !== undefined) ||
  (to.admins === true && subscriber.isAdmin) ||
  (subscriber.userId !== undefined && (to.userIds?.includes(subscriber.userId) ?? false))

export function createHub(sql: Sql): Hub {
  const subscribers = new Set<Subscriber>()
  let listener: postgres.ListenMeta | null = null
  let starting: Promise<void> | null = null

  const dispatch = (payload: string) => {
    let event: RealtimeEvent
    try {
      event = JSON.parse(payload) as RealtimeEvent
    } catch {
      return
    }
    for (const subscriber of subscribers) {
      if (wants(subscriber, event.to)) subscriber.send({ type: event.type, data: event.data })
    }
  }

  return {
    start() {
      starting ??= sql.listen(CHANNEL, dispatch).then((meta) => {
        listener = meta
      })
      return starting
    },
    async stop() {
      const active = listener
      listener = null
      starting = null
      subscribers.clear()
      await active?.unlisten()
    },
    subscribe(subscriber) {
      subscribers.add(subscriber)
      return () => {
        subscribers.delete(subscriber)
      }
    },
    subscriberCount: () => subscribers.size,
  }
}

/** The hub used by the running server. Tests make their own with createHub. */
export const hub: Hub = createHub(defaultSql)
