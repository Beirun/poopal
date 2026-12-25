// @vitest-environment node
// Entries on the device (US1 scenarios 1, 4, 6, and 7 at the data level).
import { beforeEach, describe, expect, test } from 'vitest'
import {
  countEntries,
  deleteEntry,
  insertEntry,
  listEntries,
} from '../../src/lib/local-db/entry-repo'
import type { SqlExecutor } from '../../src/lib/local-db/executor'
import { migrate } from '../../src/lib/local-db/migrations'
import { createWasmExecutor } from '../../src/lib/local-db/wasm-executor'

let db: SqlExecutor
const at = (day: number, hour = 12) => new Date(Date.UTC(2026, 11, day, hour))
const loc = '7b1c1f0e-5a2d-4c1e-9a7e-3f0c2d9b8a11'

beforeEach(async () => {
  db = await createWasmExecutor({ storage: 'memory' })
  await migrate(db)
})

describe('insertEntry', () => {
  test('a signed-out entry has no owner and is local (local_entry.owner_id, local_entry.sync_state)', async () => {
    const entry = await insertEntry(db, { owner: null, loggedAt: at(24), place: { kind: 'home' } })
    expect(entry).toMatchObject({
      owner: null,
      syncState: 'local',
      placeKind: 'home',
      locationId: null,
      locationLabel: null,
    })
    expect(entry.id).toMatch(/^[0-9a-f-]{36}$/)
    expect(entry.loggedAt).toEqual(at(24))
  })

  test('a signed-in entry is owned and waits to be sent', async () => {
    const entry = await insertEntry(db, {
      owner: 'user-1',
      loggedAt: at(24),
      place: { kind: 'unpinned' },
    })
    expect(entry).toMatchObject({
      owner: 'user-1',
      syncState: 'pending',
      placeKind: 'unpinned',
      serverSeq: null,
    })
  })

  test('a pinned place keeps its id and its name, so the history reads offline (local_entry.location_label)', async () => {
    const entry = await insertEntry(db, {
      owner: null,
      loggedAt: at(24),
      place: { kind: 'location', locationId: loc, label: 'City Mall, 2F' },
    })
    expect(entry).toMatchObject({
      placeKind: 'location',
      locationId: loc,
      locationLabel: 'City Mall, 2F',
    })
  })

  test('the id can be chosen, and a second entry with it is refused (local_entry.id)', async () => {
    const id = crypto.randomUUID()
    await insertEntry(db, { id, owner: null, loggedAt: at(24), place: { kind: 'home' } })
    await expect(
      insertEntry(db, { id, owner: null, loggedAt: at(25), place: { kind: 'home' } }),
    ).rejects.toThrow()
  })
})

describe('listEntries and countEntries', () => {
  test('signed-out screens see only unowned entries, and each user sees only their own', async () => {
    await insertEntry(db, { owner: null, loggedAt: at(24), place: { kind: 'home' } })
    await insertEntry(db, { owner: 'a', loggedAt: at(24), place: { kind: 'home' } })
    await insertEntry(db, { owner: 'a', loggedAt: at(25), place: { kind: 'home' } })
    await insertEntry(db, { owner: 'b', loggedAt: at(24), place: { kind: 'home' } })
    expect(await countEntries(db, { owner: null })).toBe(1)
    expect(await countEntries(db, { owner: 'a' })).toBe(2)
    expect(await countEntries(db, { owner: 'b' })).toBe(1)
    expect(await countEntries(db, { owner: 'nobody' })).toBe(0)
  })

  test('lists newest first', async () => {
    await insertEntry(db, { owner: null, loggedAt: at(22), place: { kind: 'home' } })
    await insertEntry(db, { owner: null, loggedAt: at(24), place: { kind: 'home' } })
    await insertEntry(db, { owner: null, loggedAt: at(23), place: { kind: 'home' } })
    const days = (await listEntries(db, { owner: null })).map((e) => e.loggedAt.getUTCDate())
    expect(days).toEqual([24, 23, 22])
  })

  test('a period includes its start and leaves out its end (scenario 2)', async () => {
    for (const day of [9, 10, 11, 12, 13])
      await insertEntry(db, { owner: null, loggedAt: at(day, 0), place: { kind: 'home' } })
    const period = { start: at(10, 0), end: at(13, 0) }
    const days = (await listEntries(db, { owner: null, period })).map((e) =>
      e.loggedAt.getUTCDate(),
    )
    expect(days).toEqual([12, 11, 10])
    expect(await countEntries(db, { owner: null, period })).toBe(3)
  })

  test('entries survive reopening the database (scenario 4)', async () => {
    await insertEntry(db, { owner: null, loggedAt: at(24), place: { kind: 'home' } })
    await migrate(db)
    expect(await countEntries(db, { owner: null })).toBe(1)
  })
})

describe('deleteEntry (scenario 6)', () => {
  test('removes a signed-out entry and lowers the count', async () => {
    const entry = await insertEntry(db, { owner: null, loggedAt: at(24), place: { kind: 'home' } })
    expect(await deleteEntry(db, entry.id, null)).toBe('removed')
    expect(await countEntries(db, { owner: null })).toBe(0)
    expect(await db.select('select 1 from local_entry where id = ?', [entry.id])).toHaveLength(0)
  })

  test('removes a signed-in entry that was never sent, without leaving anything to send', async () => {
    const entry = await insertEntry(db, { owner: 'a', loggedAt: at(24), place: { kind: 'home' } })
    expect(await deleteEntry(db, entry.id, 'a')).toBe('removed')
    expect(await db.select('select 1 from local_entry where id = ?', [entry.id])).toHaveLength(0)
  })

  test('marks an entry the server already has, so the delete can be sent (local_entry.deleted_at)', async () => {
    const entry = await insertEntry(db, { owner: 'a', loggedAt: at(24), place: { kind: 'home' } })
    await db.execute("update local_entry set sync_state = 'synced', server_seq = 7 where id = ?", [
      entry.id,
    ])
    expect(await deleteEntry(db, entry.id, 'a')).toBe('marked')
    expect(await countEntries(db, { owner: 'a' })).toBe(0)
    const [row] = await db.select<{ deleted_at: string | null; sync_state: string }>(
      'select deleted_at, sync_state from local_entry where id = ?',
      [entry.id],
    )
    expect(row?.deleted_at).not.toBeNull()
    expect(row?.sync_state).toBe('pending')
  })

  test('does nothing for another owner’s entry or one that does not exist', async () => {
    const entry = await insertEntry(db, { owner: 'a', loggedAt: at(24), place: { kind: 'home' } })
    expect(await deleteEntry(db, entry.id, 'b')).toBe('missing')
    expect(await deleteEntry(db, entry.id, null)).toBe('missing')
    expect(await deleteEntry(db, crypto.randomUUID(), 'a')).toBe('missing')
    expect(await countEntries(db, { owner: 'a' })).toBe(1)
  })
})
