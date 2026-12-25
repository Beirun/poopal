// @vitest-environment node
// Telling the server the signed-in user was active today (US8 scenario 3; FR-066; data-model.md activity_outbox).
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { ApiError, NetworkError } from '../../src/lib/api-client'
import { createActivity } from '../../src/lib/activity'
import { fixedClock, type FixedClock } from '../../src/lib/clock'
import type { SqlExecutor } from '../../src/lib/local-db/executor'
import { migrate } from '../../src/lib/local-db/migrations'
import { createWasmExecutor } from '../../src/lib/local-db/wasm-executor'

let db: SqlExecutor
let clock: FixedClock
const DAY = 86_400_000

beforeEach(async () => {
  db = await createWasmExecutor({ storage: 'memory' })
  await migrate(db)
  clock = fixedClock(new Date('2026-12-24T10:00:00Z'))
})

type Outcome = 'ok' | Error

function setup(options: { online?: boolean; owner?: string | null } = {}) {
  let online = options.online ?? true
  let owner: string | null = options.owner === undefined ? 'user-1' : options.owner
  const netListeners = new Set<(online: boolean) => void>()
  const viewListeners = new Set<(visible: boolean) => void>()
  const outcomes: Outcome[] = []
  const sent: { path: string; occurredAt: string }[] = []
  const api = {
    post: vi.fn(async (path: string, body: { occurredAt: string }) => {
      const outcome = outcomes.shift() ?? 'ok'
      if (outcome !== 'ok') throw outcome
      sent.push({ path, occurredAt: body.occurredAt })
      return undefined
    }),
  }
  const activity = createActivity({
    db,
    api: api as never,
    owner: () => owner,
    clock,
    network: {
      isOnline: () => online,
      subscribe: (l) => {
        netListeners.add(l)
        return () => netListeners.delete(l)
      },
    },
    visibility: {
      subscribe: (l) => {
        viewListeners.add(l)
        return () => viewListeners.delete(l)
      },
    },
  })
  return {
    activity,
    api,
    sent,
    outcomes,
    setOwner: (next: string | null) => (owner = next),
    setOnline(value: boolean) {
      online = value
      for (const l of netListeners) l(value)
    },
    show: (visible: boolean) => {
      for (const l of viewListeners) l(visible)
    },
    listeners: () => netListeners.size + viewListeners.size,
  }
}

const outbox = () =>
  db.select<{ day: string; occurred_at: string; sent: number }>(
    'select day, occurred_at, sent from activity_outbox order by day',
  )
const flush = () => new Promise((resolve) => setTimeout(resolve, 10))

describe('opening the app (FR-066)', () => {
  test('starting sends one ping for today with the time it happened', async () => {
    const { activity, sent } = setup()
    const stop = activity.start()
    await flush()
    expect(sent).toEqual([{ path: '/v1/activity', occurredAt: '2026-12-24T10:00:00.000Z' }])
    expect(await outbox()).toEqual([
      { day: '2026-12-24', occurred_at: '2026-12-24T10:00:00.000Z', sent: 1 },
    ])
    stop()
  })

  test('nothing is sent or kept when nobody is signed in', async () => {
    const { activity, api } = setup({ owner: null })
    await activity.ping()
    expect(api.post).not.toHaveBeenCalled()
    expect(await outbox()).toEqual([])
  })

  test('a second ping the same day is not sent again', async () => {
    const { activity, sent } = setup()
    await activity.ping()
    clock.advance(3 * 3_600_000)
    await activity.ping()
    await activity.ping()
    expect(sent).toHaveLength(1)
  })

  test('the next day is a new ping', async () => {
    const { activity, sent } = setup()
    await activity.ping()
    clock.advance(DAY)
    await activity.ping()
    expect(sent.map((s) => s.occurredAt.slice(0, 10))).toEqual(['2026-12-24', '2026-12-25'])
  })

  test('the day is the UTC day, so a ping just after midnight UTC is a new day', async () => {
    const { activity, sent } = setup()
    clock.set(new Date('2026-12-24T23:59:59Z'))
    await activity.ping()
    clock.set(new Date('2026-12-25T00:00:01Z'))
    await activity.ping()
    expect(sent).toHaveLength(2)
  })
})

describe('coming back from the background', () => {
  test('a return to the app sends a ping when it is a new day', async () => {
    const { activity, sent, show } = setup()
    const stop = activity.start()
    await flush()
    clock.advance(DAY)
    show(true)
    await flush()
    expect(sent).toHaveLength(2)
    stop()
  })

  test('going to the background sends nothing', async () => {
    const { activity, sent, show } = setup()
    const stop = activity.start()
    await flush()
    clock.advance(DAY)
    show(false)
    await flush()
    expect(sent).toHaveLength(1)
    stop()
  })

  test('a return on the same day sends nothing more', async () => {
    const { activity, sent, show } = setup()
    const stop = activity.start()
    await flush()
    show(true)
    show(true)
    await flush()
    expect(sent).toHaveLength(1)
    stop()
  })

  test('stopping removes what it listened to', async () => {
    const { activity, listeners } = setup()
    const stop = activity.start()
    expect(listeners()).toBeGreaterThan(0)
    stop()
    expect(listeners()).toBe(0)
  })
})

describe('signing in', () => {
  test('a different person signing in the same day is still counted for themselves', async () => {
    const { activity, sent, setOwner } = setup()
    await activity.ping()
    setOwner('user-2')
    await activity.ping()
    expect(sent).toHaveLength(2)
  })

  test('the first person coming back the same day is not counted twice', async () => {
    const { activity, sent, setOwner } = setup()
    await activity.ping()
    setOwner('user-2')
    await activity.ping()
    setOwner('user-1')
    await activity.ping()
    expect(sent).toHaveLength(3 - 1)
  })
})

describe('without a network (FR-066)', () => {
  test('the ping is kept for the day it happened and nothing is sent', async () => {
    const { activity, api } = setup({ online: false })
    await activity.ping()
    expect(api.post).not.toHaveBeenCalled()
    expect(await outbox()).toEqual([
      { day: '2026-12-24', occurred_at: '2026-12-24T10:00:00.000Z', sent: 0 },
    ])
  })

  test('is sent when the network returns, with its original time', async () => {
    const { activity, sent, setOnline } = setup({ online: false })
    const stop = activity.start()
    await flush()
    clock.advance(5 * 3_600_000)
    setOnline(true)
    await flush()
    expect(sent).toEqual([{ path: '/v1/activity', occurredAt: '2026-12-24T10:00:00.000Z' }])
    expect((await outbox())[0]!.sent).toBe(1)
    stop()
  })

  test('several offline days are each sent for their own day, oldest first', async () => {
    const { activity, sent, setOnline } = setup({ online: false })
    await activity.ping()
    clock.advance(DAY)
    await activity.ping()
    clock.advance(DAY)
    await activity.ping()
    setOnline(true)
    await activity.flush()
    expect(sent.map((s) => s.occurredAt.slice(0, 10))).toEqual([
      '2026-12-24',
      '2026-12-25',
      '2026-12-26',
    ])
  })

  test('being offline many times the same day keeps one row', async () => {
    const { activity } = setup({ online: false })
    await activity.ping()
    await activity.ping()
    await activity.ping()
    expect(await outbox()).toHaveLength(1)
  })

  test('a network failure while sending keeps it for later', async () => {
    const { activity, outcomes, sent } = setup()
    outcomes.push(new NetworkError())
    await activity.ping()
    expect((await outbox())[0]!.sent).toBe(0)
    await activity.flush()
    expect(sent).toHaveLength(1)
    expect((await outbox())[0]!.sent).toBe(1)
  })

  test('a failure on the first of two days stops there, and the second waits', async () => {
    const { activity, outcomes, sent, setOnline } = setup({ online: false })
    await activity.ping()
    clock.advance(DAY)
    await activity.ping()
    setOnline(true)
    outcomes.push(new NetworkError())
    await activity.flush()
    expect(sent).toHaveLength(0)
    await activity.flush()
    expect(sent).toHaveLength(2)
  })

  test('an answer saying the time is refused is not retried for ever', async () => {
    const { activity, outcomes, api } = setup()
    outcomes.push(new ApiError('validation_failed', 422, 'too old'))
    await activity.ping()
    expect((await outbox())[0]!.sent).toBe(1)
    await activity.flush()
    expect(api.post).toHaveBeenCalledTimes(1)
  })

  test('a server error keeps it to try again', async () => {
    const { activity, outcomes } = setup()
    outcomes.push(new ApiError('unknown', 503, 'down'))
    await activity.ping()
    expect((await outbox())[0]!.sent).toBe(0)
  })

  test('being signed out on the server keeps it for the next sign-in', async () => {
    const { activity, outcomes } = setup()
    outcomes.push(new ApiError('unauthenticated', 401, 'no'))
    await activity.ping()
    expect((await outbox())[0]!.sent).toBe(0)
  })
})

describe('a different person on the same phone', () => {
  test('never sends the first person’s kept ping as the second person', async () => {
    const { activity, sent, setOwner, setOnline } = setup({ online: false })
    await activity.ping()
    setOwner('user-2')
    setOnline(true)
    await activity.ping()
    // Only today's ping for the second person. The first person's queued row is dropped.
    expect(sent).toHaveLength(1)
    const rows = await outbox()
    expect(rows).toHaveLength(1)
    expect(rows[0]!.sent).toBe(1)
  })
})

describe('tidying up', () => {
  test('sent rows older than two weeks are removed', async () => {
    const { activity } = setup()
    await db.execute(
      "insert into activity_outbox (day, occurred_at, sent) values ('2026-11-01', '2026-11-01T10:00:00.000Z', 1)",
    )
    await activity.ping()
    expect((await outbox()).map((r) => r.day)).toEqual(['2026-12-24'])
  })

  test('unsent rows are never removed by tidying', async () => {
    const { activity } = setup({ online: false })
    await db.execute(
      "insert into activity_outbox (day, occurred_at, sent) values ('2026-11-01', '2026-11-01T10:00:00.000Z', 0)",
    )
    await activity.ping()
    expect((await outbox()).map((r) => r.day)).toContain('2026-11-01')
  })
})
