// @vitest-environment node
// What happens to entries on the device when someone signs in and out (US9 scenarios 6 and 7; SC-004; FR-026; FR-076).
import type { EntryChange } from '@poopal/shared'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { useSessionStore } from '../../src/features/auth/session'
import type { SqlExecutor } from '../../src/lib/local-db/executor'
import { insertEntry, listEntries } from '../../src/lib/local-db/entry-repo'
import { setLocalDb } from '../../src/lib/local-db'
import { migrate } from '../../src/lib/local-db/migrations'
import { countPending, getMeta, setMeta } from '../../src/lib/local-db/sync-repo'
import { createWasmExecutor } from '../../src/lib/local-db/wasm-executor'
import { setServices } from '../../src/lib/services'
import { carryOverLocalEntries, purgeAccountData } from '../../src/lib/sync/session-lifecycle'
import { createSyncEngine } from '../../src/lib/sync/sync-engine'
import { createMemoryTokenStorage } from '../../src/lib/token-storage'

let db: SqlExecutor
const at = (day: number, hour = 12) => new Date(Date.UTC(2026, 11, day, hour))

beforeEach(async () => {
  db = await createWasmExecutor({ storage: 'memory' })
  await migrate(db)
  setLocalDb(db)
  setActivePinia(createPinia())
})

const local = (day: number, kind: 'home' | 'unpinned' = 'home') =>
  insertEntry(db, { owner: null, loggedAt: at(day), place: { kind } })
const rows = () =>
  db.select<{ id: string; owner_id: string | null; sync_state: string; deleted_at: string | null }>(
    'select id, owner_id, sync_state, deleted_at from local_entry order by logged_at',
  )

describe('signing in: entries made while signed out join the account (scenario 6)', () => {
  test('every unowned entry becomes the user’s and waits to be sent', async () => {
    const a = await local(20)
    const b = await local(21, 'unpinned')
    const c = await local(22)
    expect(await carryOverLocalEntries(db, 'user-1')).toBe(3)
    const all = await rows()
    expect(all.map((r) => r.id)).toEqual([a.id, b.id, c.id])
    expect(all.every((r) => r.owner_id === 'user-1' && r.sync_state === 'pending')).toBe(true)
    expect(await countPending(db, 'user-1')).toBe(3)
  })

  test('keeps each entry’s id, time, and place, so nothing is lost or changed', async () => {
    const e = await insertEntry(db, {
      owner: null,
      loggedAt: at(20, 7),
      place: {
        kind: 'location',
        locationId: '00000000-0000-4000-8000-000000000101',
        label: 'Plaza',
      },
    })
    await carryOverLocalEntries(db, 'user-1')
    const [mine] = await listEntries(db, { owner: 'user-1' })
    expect(mine).toMatchObject({
      id: e.id,
      loggedAt: at(20, 7),
      placeKind: 'location',
      locationId: '00000000-0000-4000-8000-000000000101',
      locationLabel: 'Plaza',
    })
  })

  test('an entry that someone else owns is never taken', async () => {
    await insertEntry(db, { owner: 'someone-else', loggedAt: at(20), place: { kind: 'home' } })
    await local(21)
    expect(await carryOverLocalEntries(db, 'user-1')).toBe(1)
    expect((await rows()).filter((r) => r.owner_id === 'someone-else')).toHaveLength(1)
  })

  test('a second carry-over finds nothing more, so nothing is added twice', async () => {
    await local(20)
    await local(21)
    expect(await carryOverLocalEntries(db, 'user-1')).toBe(2)
    expect(await carryOverLocalEntries(db, 'user-1')).toBe(0)
    expect(await rows()).toHaveLength(2)
  })

  test('with nothing on the device it does nothing', async () => {
    expect(await carryOverLocalEntries(db, 'user-1')).toBe(0)
  })

  test('a signed-out entry made after an earlier carry-over joins on the next sign-in only', async () => {
    await local(20)
    await carryOverLocalEntries(db, 'user-1')
    await local(21)
    expect(await countPending(db, 'user-1')).toBe(1)
    expect(await carryOverLocalEntries(db, 'user-1')).toBe(1)
    expect(await countPending(db, 'user-1')).toBe(2)
  })

  test('are sent once each, and a second sync sends nothing (SC-004)', async () => {
    const sentIds: string[] = []
    const api = {
      put: vi.fn(async (path: string) => {
        sentIds.push(path.split('/').pop()!)
      }),
      delete: vi.fn(),
      get: vi.fn(async () => ({ items: [] as EntryChange[], cursor: 0, hasMore: false })),
    }
    const engine = createSyncEngine({
      db,
      api: api as never,
      owner: () => 'user-1',
      network: { isOnline: () => true, subscribe: () => () => {} },
    })
    const made = [await local(20), await local(21), await local(22)]
    await carryOverLocalEntries(db, 'user-1')
    await engine.sync()
    expect(sentIds.sort()).toEqual(made.map((m) => m.id).sort())
    await engine.sync()
    expect(api.put).toHaveBeenCalledTimes(3)
    expect(await countPending(db, 'user-1')).toBe(0)
  })
})

describe('signing out (scenario 7; FR-076)', () => {
  test('removes the signed-in person’s entries from the device and keeps the unowned ones', async () => {
    await local(20)
    await carryOverLocalEntries(db, 'user-1')
    await local(21)
    await insertEntry(db, { owner: 'user-2', loggedAt: at(22), place: { kind: 'home' } })
    await purgeAccountData(db, 'user-1')
    const left = await rows()
    expect(left.map((r) => r.owner_id).sort()).toEqual([null, 'user-2'].sort())
  })

  test('forgets where the pull stopped, so signing in again fetches everything', async () => {
    await setMeta(db, 'entries_cursor:user-1', '42')
    await setMeta(db, 'entries_cursor:user-2', '7')
    await purgeAccountData(db, 'user-1')
    expect(await getMeta(db, 'entries_cursor:user-1')).toBeNull()
    expect(await getMeta(db, 'entries_cursor:user-2')).toBe('7')
  })

  test('removes entries marked for deletion too', async () => {
    await db.execute(
      "insert into local_entry (id, owner_id, logged_at, place_kind, location_id, location_label, sync_state, deleted_at, server_seq, created_at) values ('d1', 'user-1', '2026-12-20T00:00:00.000Z', 'home', null, null, 'pending', '2026-12-21T00:00:00.000Z', 5, '2026-12-20T00:00:00.000Z')",
    )
    await purgeAccountData(db, 'user-1')
    expect(await rows()).toEqual([])
  })

  test('the full round trip: sign in, sign out, make more entries, sign in again', async () => {
    const first = [await local(20), await local(21), await local(22)]
    await carryOverLocalEntries(db, 'user-1')
    // They reached the account.
    await db.execute("update local_entry set sync_state = 'synced', server_seq = 1")
    await purgeAccountData(db, 'user-1')
    expect(await rows()).toEqual([])

    const next = [await local(23), await local(24)]
    expect(await carryOverLocalEntries(db, 'user-1')).toBe(2)
    // The pull brings back the three the account already has.
    const server: EntryChange[] = first.map((e, i) => ({
      id: e.id,
      seq: i + 1,
      deleted: false,
      entry: {
        id: e.id,
        loggedAt: e.loggedAt.toISOString(),
        placeKind: 'home',
        locationId: null,
      },
    }))
    const engine = createSyncEngine({
      db,
      api: {
        put: vi.fn(async () => undefined),
        delete: vi.fn(),
        get: vi.fn(async () => ({ items: server, cursor: 3, hasMore: false })),
      } as never,
      owner: () => 'user-1',
      network: { isOnline: () => true, subscribe: () => () => {} },
    })
    await engine.sync()
    const all = await listEntries(db, { owner: 'user-1' })
    expect(all).toHaveLength(5)
    expect(new Set(all.map((e) => e.id)).size).toBe(5)
    expect(all.map((e) => e.id).sort()).toEqual([...first, ...next].map((e) => e.id).sort())
  })
})

describe('in the session store', () => {
  function fakeServices(role: 'user' | 'admin') {
    const tokens = createMemoryTokenStorage()
    const auth = {
      signIn: { email: vi.fn(async () => (await tokens.set('t'), { data: {}, error: null })) },
      signUp: { email: vi.fn(async () => (await tokens.set('t'), { data: {}, error: null })) },
      signOut: vi.fn(async () => ({ data: {}, error: null })),
    }
    const me = {
      id: 'user-1',
      name: 'Sam',
      email: 'sam@poopal.test',
      role,
      suggestions: { pending: 0, limit: 5 },
    }
    setServices({
      tokenStorage: tokens,
      auth,
      api: { get: vi.fn(async () => me), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
    } as never)
    return { auth }
  }

  test('signing in carries over the entries, and they are already the user’s when the user appears', async () => {
    fakeServices('user')
    await local(20)
    await local(21)
    const session = useSessionStore()
    expect((await session.signIn('sam@poopal.test', 'password-123')).ok).toBe(true)
    expect(session.user?.id).toBe('user-1')
    expect(await countPending(db, 'user-1')).toBe(2)
  })

  test('signing up does the same', async () => {
    fakeServices('user')
    await local(20)
    const session = useSessionStore()
    await session.signUp({
      name: 'Sam',
      email: 'sam@poopal.test',
      password: 'password-123',
      firstName: 'Sam',
      lastName: 'Cruz',
      gender: 'female',
      birthdate: '1995-05-17',
    })
    expect(await countPending(db, 'user-1')).toBe(1)
  })

  test('an admin has no personal tracking, so nothing is carried over and the entries stay on the device', async () => {
    fakeServices('admin')
    await local(20)
    const session = useSessionStore()
    await session.signIn('admin@poopal.test', 'password-123')
    expect((await rows())[0]!.owner_id).toBeNull()
  })

  test('a failed sign-in leaves the entries alone (edge case: wrong credentials)', async () => {
    const tokens = createMemoryTokenStorage()
    setServices({
      tokenStorage: tokens,
      auth: {
        signIn: {
          email: vi.fn(async () => ({ data: null, error: { message: 'x', status: 401 } })),
        },
      },
      api: { get: vi.fn() },
    } as never)
    await local(20)
    const session = useSessionStore()
    expect((await session.signIn('a@b.test', 'wrong-password')).ok).toBe(false)
    expect((await rows())[0]!.owner_id).toBeNull()
  })

  test('signing out removes the account’s entries from the device and keeps the unowned ones', async () => {
    const { auth } = fakeServices('user')
    const session = useSessionStore()
    await local(20)
    await session.signIn('sam@poopal.test', 'password-123')
    await insertEntry(db, { owner: 'user-1', loggedAt: at(22), place: { kind: 'home' } })
    await session.signOut()
    expect(auth.signOut).toHaveBeenCalled()
    expect(session.user).toBeNull()
    expect(await rows()).toEqual([])
    await local(23)
    expect((await rows()).map((r) => r.owner_id)).toEqual([null])
  })

  test('signing out when nobody is signed in changes nothing on the device', async () => {
    fakeServices('user')
    await local(20)
    await useSessionStore().signOut()
    expect(await rows()).toHaveLength(1)
  })
})
