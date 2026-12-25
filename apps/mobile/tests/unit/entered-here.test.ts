// @vitest-environment node
// The "N have entered here" icon: active or grayed (US4 scenarios 4 to 8; FR-035; research.md section 8).
import { beforeEach, describe, expect, test } from 'vitest'
import { deleteEntry, insertEntry } from '../../src/lib/local-db/entry-repo'
import { hasEnteredHere, localEntryAt } from '../../src/lib/local-db/entered-here'
import type { SqlExecutor } from '../../src/lib/local-db/executor'
import { migrate } from '../../src/lib/local-db/migrations'
import { createWasmExecutor } from '../../src/lib/local-db/wasm-executor'
import { enteredHereView } from '../../src/features/map/entered-here'

let db: SqlExecutor
const here = '7b1c1f0e-5a2d-4c1e-9a7e-3f0c2d9b8a11'
const elsewhere = '00000000-0000-4000-8000-000000000002'
const pinned = (locationId: string) => ({
  kind: 'location' as const,
  locationId,
  label: 'Somewhere',
})
const when = new Date(Date.UTC(2026, 11, 24, 12))

beforeEach(async () => {
  db = await createWasmExecutor({ storage: 'memory' })
  await migrate(db)
})

describe('localEntryAt (entries on this device)', () => {
  test('is true when the signed-out user has an entry at that toilet (local_entry.location_id)', async () => {
    await insertEntry(db, { owner: null, loggedAt: when, place: pinned(here) })
    expect(await localEntryAt(db, null, here)).toBe(true)
    expect(await localEntryAt(db, null, elsewhere)).toBe(false)
  })

  test('only counts the viewer’s own entries', async () => {
    await insertEntry(db, { owner: 'a', loggedAt: when, place: pinned(here) })
    expect(await localEntryAt(db, 'a', here)).toBe(true)
    expect(await localEntryAt(db, 'b', here)).toBe(false)
    expect(await localEntryAt(db, null, here)).toBe(false)
  })

  test('home and unpinned entries never light up a toilet', async () => {
    await insertEntry(db, { owner: null, loggedAt: when, place: { kind: 'home' } })
    await insertEntry(db, { owner: null, loggedAt: when, place: { kind: 'unpinned' } })
    expect(await localEntryAt(db, null, here)).toBe(false)
  })

  test('goes false once the only entry is deleted (local_entry.deleted_at, scenario 8)', async () => {
    const entry = await insertEntry(db, { owner: null, loggedAt: when, place: pinned(here) })
    await deleteEntry(db, entry.id, null)
    expect(await localEntryAt(db, null, here)).toBe(false)
  })

  test('stays true while one of several entries remains', async () => {
    const first = await insertEntry(db, { owner: null, loggedAt: when, place: pinned(here) })
    await insertEntry(db, { owner: null, loggedAt: when, place: pinned(here) })
    await deleteEntry(db, first.id, null)
    expect(await localEntryAt(db, null, here)).toBe(true)
  })

  test('counts an entry that is still waiting to be sent', async () => {
    const entry = await insertEntry(db, { owner: 'a', loggedAt: when, place: pinned(here) })
    expect(entry.syncState).toBe('pending')
    expect(await localEntryAt(db, 'a', here)).toBe(true)
  })

  test('a signed-in entry the server already deleted and this device is still sending is not counted', async () => {
    const entry = await insertEntry(db, { owner: 'a', loggedAt: when, place: pinned(here) })
    await db.execute("update local_entry set sync_state = 'synced', server_seq = 3 where id = ?", [
      entry.id,
    ])
    await deleteEntry(db, entry.id, 'a')
    expect(await localEntryAt(db, 'a', here)).toBe(false)
  })
})

describe('hasEnteredHere (the icon rule)', () => {
  test('active when the server says so, or when this device has a live entry', () => {
    expect(hasEnteredHere({ serverSays: true, localEntry: false, isAdmin: false })).toBe(true)
    expect(hasEnteredHere({ serverSays: false, localEntry: true, isAdmin: false })).toBe(true)
    expect(hasEnteredHere({ serverSays: true, localEntry: true, isAdmin: false })).toBe(true)
  })

  test('grayed out when neither says so', () => {
    expect(hasEnteredHere({ serverSays: false, localEntry: false, isAdmin: false })).toBe(false)
    expect(hasEnteredHere({ serverSays: undefined, localEntry: false, isAdmin: false })).toBe(false)
  })

  test('always grayed out for an admin, who has no personal tracking', () => {
    expect(hasEnteredHere({ serverSays: true, localEntry: true, isAdmin: true })).toBe(false)
  })
})

describe('enteredHereView (what the drawer shows)', () => {
  test('uses the server’s number, which ignores entries still waiting to be sent', () => {
    expect(
      enteredHereView({ serverCount: 4, serverSays: true, localEntry: true, isAdmin: false }),
    ).toEqual({
      count: 4,
      active: true,
      text: '4 have entered here',
    })
  })

  test('a waiting entry can make the icon active before the number changes', () => {
    expect(
      enteredHereView({ serverCount: 0, serverSays: false, localEntry: true, isAdmin: false }),
    ).toEqual({
      count: 0,
      active: true,
      text: '0 have entered here',
    })
  })

  test('reads naturally for one person and for nobody', () => {
    expect(
      enteredHereView({ serverCount: 1, serverSays: false, localEntry: false, isAdmin: false })
        .text,
    ).toBe('1 has entered here')
    expect(
      enteredHereView({ serverCount: 0, serverSays: false, localEntry: false, isAdmin: false })
        .text,
    ).toBe('0 have entered here')
  })

  test('an admin sees the number but a grayed icon', () => {
    const view = enteredHereView({
      serverCount: 7,
      serverSays: true,
      localEntry: true,
      isAdmin: true,
    })
    expect(view).toMatchObject({ count: 7, active: false })
  })
})
