// @vitest-environment node
// Keeping a signed-in user's entries in step with the account (FR-025; US2 scenario 15; SC-022).
import type { EntryChange } from '@poopal/shared'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { NetworkError, ApiError } from '../../src/lib/api-client'
import type { SqlExecutor } from '../../src/lib/local-db/executor'
import {
  countEntries,
  deleteEntry,
  insertEntry,
  listEntries,
} from '../../src/lib/local-db/entry-repo'
import { migrate } from '../../src/lib/local-db/migrations'
import { createWasmExecutor } from '../../src/lib/local-db/wasm-executor'
import { createSyncEngine } from '../../src/lib/sync/sync-engine'

let db: SqlExecutor
const at = (day: number) => new Date(Date.UTC(2026, 11, day, 12))

beforeEach(async () => {
  db = await createWasmExecutor({ storage: 'memory' })
  await migrate(db)
})

type Page = { items: EntryChange[]; cursor: number; hasMore: boolean }

function setup(options: { online?: boolean; owner?: string | null; pages?: Page[] } = {}) {
  let online = options.online ?? true
  const listeners = new Set<(online: boolean) => void>()
  const pages = [...(options.pages ?? [])]
  const calls: { method: string; path: string; body?: unknown }[] = []
  const api = {
    put: vi.fn(async (path: string, body?: unknown) => {
      calls.push({ method: 'PUT', path, body })
      return undefined
    }),
    delete: vi.fn(async (path: string) => {
      calls.push({ method: 'DELETE', path })
      return undefined
    }),
    get: vi.fn(async (path: string) => {
      calls.push({ method: 'GET', path })
      return pages.shift() ?? { items: [], cursor: 0, hasMore: false }
    }),
  }
  const network = {
    isOnline: () => online,
    subscribe: (listener: (online: boolean) => void) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
  const onChanged = vi.fn()
  const engine = createSyncEngine({
    db,
    api: api as never,
    owner: () => (options.owner === undefined ? 'user-1' : options.owner),
    network,
    onChanged,
  })
  return {
    engine,
    api,
    calls,
    onChanged,
    setOnline(value: boolean) {
      online = value
      for (const listener of listeners) listener(value)
    },
  }
}

const entryChange = (id: string, seq: number, day = 20): EntryChange => ({
  id,
  seq,
  deleted: false,
  entry: { id, loggedAt: at(day).toISOString(), placeKind: 'home', locationId: null },
})

describe('pushing entries made on this device', () => {
  test('an entry saved offline shows at once and stays pending, and nothing is sent', async () => {
    const { engine, api } = setup({ online: false })
    const entry = await insertEntry(db, {
      owner: 'user-1',
      loggedAt: at(24),
      place: { kind: 'home' },
    })
    await engine.sync()
    expect(api.put).not.toHaveBeenCalled()
    expect(await countEntries(db, { owner: 'user-1' })).toBe(1)
    expect((await listEntries(db, { owner: 'user-1' }))[0]).toMatchObject({
      id: entry.id,
      syncState: 'pending',
    })
    expect(await engine.pendingCount()).toBe(1)
  })

  test('sends each pending entry once it can, by its own id, and marks it synced', async () => {
    const { engine, calls } = setup()
    const entry = await insertEntry(db, {
      owner: 'user-1',
      loggedAt: at(24),
      place: { kind: 'unpinned' },
    })
    await engine.sync()
    expect(calls[0]).toEqual({
      method: 'PUT',
      path: `/v1/entries/${entry.id}`,
      body: { loggedAt: at(24).toISOString(), placeKind: 'unpinned', locationId: null },
    })
    expect((await listEntries(db, { owner: 'user-1' }))[0]?.syncState).toBe('synced')
    expect(await engine.pendingCount()).toBe(0)
    calls.length = 0
    await engine.sync()
    expect(calls.filter((call) => call.method === 'PUT')).toHaveLength(0)
  })

  test('sends a pinned place with its location id (local_entry.location_id)', async () => {
    const { engine, calls } = setup()
    const locationId = crypto.randomUUID()
    await insertEntry(db, {
      owner: 'user-1',
      loggedAt: at(24),
      place: { kind: 'location', locationId, label: 'Mall' },
    })
    await engine.sync()
    expect(calls[0]?.body).toMatchObject({ placeKind: 'location', locationId })
  })

  test('keeps an entry pending when the network drops, and tries again later (local_entry.sync_state)', async () => {
    const { engine, api } = setup()
    await insertEntry(db, { owner: 'user-1', loggedAt: at(24), place: { kind: 'home' } })
    api.put.mockRejectedValueOnce(new NetworkError())
    await engine.sync()
    expect(await engine.pendingCount()).toBe(1)
    await engine.sync()
    expect(await engine.pendingCount()).toBe(0)
    expect(api.put).toHaveBeenCalledTimes(2)
    expect(api.put.mock.calls[0]?.[0]).toBe(api.put.mock.calls[1]?.[0])
  })

  test('a rejected entry does not hold up the ones behind it', async () => {
    const { engine, api } = setup()
    const first = await insertEntry(db, {
      owner: 'user-1',
      loggedAt: at(23),
      place: { kind: 'home' },
    })
    await insertEntry(db, { owner: 'user-1', loggedAt: at(24), place: { kind: 'home' } })
    api.put.mockRejectedValueOnce(new ApiError('validation_failed', 422, 'No'))
    await engine.sync()
    expect(await engine.pendingCount()).toBe(1)
    const pending = (await listEntries(db, { owner: 'user-1' })).filter(
      (e) => e.syncState === 'pending',
    )
    expect(pending.map((e) => e.id)).toEqual([first.id])
  })
})

describe('deleting', () => {
  test('an entry that was never sent is removed and never sent (local_entry.deleted_at)', async () => {
    const { engine, api } = setup()
    const entry = await insertEntry(db, {
      owner: 'user-1',
      loggedAt: at(24),
      place: { kind: 'home' },
    })
    await deleteEntry(db, entry.id, 'user-1')
    await engine.sync()
    expect(api.put).not.toHaveBeenCalled()
    expect(api.delete).not.toHaveBeenCalled()
    expect(await db.select('select 1 from local_entry')).toHaveLength(0)
  })

  test('an entry the server has is deleted there too, then forgotten here', async () => {
    const { engine, calls } = setup()
    const entry = await insertEntry(db, {
      owner: 'user-1',
      loggedAt: at(24),
      place: { kind: 'home' },
    })
    await engine.sync()
    await deleteEntry(db, entry.id, 'user-1')
    expect(await engine.pendingCount()).toBe(1)
    await engine.sync()
    expect(
      calls.some((call) => call.method === 'DELETE' && call.path === `/v1/entries/${entry.id}`),
    ).toBe(true)
    expect(await db.select('select 1 from local_entry where id = ?', [entry.id])).toHaveLength(0)
  })
})

describe('pulling what other devices did', () => {
  test('adds entries from the server as synced, and remembers the cursor (local_entry.server_seq)', async () => {
    const a = crypto.randomUUID()
    const b = crypto.randomUUID()
    const { engine, calls } = setup({
      pages: [{ items: [entryChange(a, 5), entryChange(b, 6)], cursor: 6, hasMore: false }],
    })
    await engine.sync()
    const entries = await listEntries(db, { owner: 'user-1' })
    expect(entries.map((e) => e.id).sort()).toEqual([a, b].sort())
    expect(entries.every((e) => e.syncState === 'synced')).toBe(true)
    expect(entries.map((e) => e.serverSeq).sort()).toEqual([5, 6])
    expect(calls[0]?.path).toBe('/v1/entries/changes?since=0&limit=200')
    await engine.sync()
    expect(calls.at(-1)?.path).toBe('/v1/entries/changes?since=6&limit=200')
  })

  test('reads every page', async () => {
    const ids = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()]
    const { engine } = setup({
      pages: [
        { items: [entryChange(ids[0]!, 1), entryChange(ids[1]!, 2)], cursor: 2, hasMore: true },
        { items: [entryChange(ids[2]!, 3)], cursor: 3, hasMore: false },
      ],
    })
    await engine.sync()
    expect(await countEntries(db, { owner: 'user-1' })).toBe(3)
  })

  test('removes an entry another device deleted', async () => {
    const id = crypto.randomUUID()
    const first = setup({ pages: [{ items: [entryChange(id, 1)], cursor: 1, hasMore: false }] })
    await first.engine.sync()
    const second = setup({
      pages: [{ items: [{ id, seq: 2, deleted: true }], cursor: 2, hasMore: false }],
    })
    await second.engine.sync()
    expect(await countEntries(db, { owner: 'user-1' })).toBe(0)
  })

  test('does not duplicate an entry this device already has', async () => {
    const { engine } = setup()
    const entry = await insertEntry(db, {
      owner: 'user-1',
      loggedAt: at(24),
      place: { kind: 'home' },
    })
    const again = setup({
      pages: [{ items: [entryChange(entry.id, 9, 24)], cursor: 9, hasMore: false }],
    })
    await engine.sync()
    await again.engine.sync()
    expect(await countEntries(db, { owner: 'user-1' })).toBe(1)
  })

  test('does not bring back an entry that was deleted here and is waiting to tell the server', async () => {
    const id = crypto.randomUUID()
    const { engine, api } = setup({
      pages: [{ items: [entryChange(id, 1)], cursor: 1, hasMore: false }],
    })
    await engine.sync()
    await deleteEntry(db, id, 'user-1')
    api.get.mockResolvedValueOnce({ items: [entryChange(id, 1)], cursor: 1, hasMore: false })
    api.delete.mockRejectedValueOnce(new NetworkError())
    await engine.sync()
    expect(await countEntries(db, { owner: 'user-1' })).toBe(0)
  })

  test('tells the screen when entries changed', async () => {
    const { engine, onChanged } = setup({
      pages: [{ items: [entryChange(crypto.randomUUID(), 1)], cursor: 1, hasMore: false }],
    })
    await engine.sync()
    expect(onChanged).toHaveBeenCalled()
  })
})

describe('when it runs', () => {
  test('does nothing when signed out', async () => {
    const { engine, api } = setup({ owner: null })
    await engine.sync()
    expect(api.put).not.toHaveBeenCalled()
    expect(api.get).not.toHaveBeenCalled()
  })

  test('two requests at once share one run', async () => {
    const { engine, api } = setup()
    await insertEntry(db, { owner: 'user-1', loggedAt: at(24), place: { kind: 'home' } })
    await Promise.all([engine.sync(), engine.sync(), engine.sync()])
    expect(api.put).toHaveBeenCalledTimes(1)
  })

  test('starts when the network comes back', async () => {
    const harness = setup({ online: false })
    await insertEntry(db, { owner: 'user-1', loggedAt: at(24), place: { kind: 'home' } })
    const stop = harness.engine.start()
    harness.setOnline(true)
    await vi.waitFor(() => expect(harness.api.put).toHaveBeenCalledTimes(1))
    stop()
    harness.setOnline(false)
    harness.setOnline(true)
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(harness.api.get.mock.calls.length).toBeLessThanOrEqual(2)
  })

  test('an entries.changed event pulls', async () => {
    const harness = setup({
      pages: [{ items: [entryChange(crypto.randomUUID(), 1)], cursor: 1, hasMore: false }],
    })
    harness.engine.entriesChanged()
    await vi.waitFor(() => expect(harness.api.get).toHaveBeenCalled())
  })
})
