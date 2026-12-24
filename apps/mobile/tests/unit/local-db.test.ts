// @vitest-environment node
// The on-device database: migrations and the constraints from data-model.md (local_entry, activity_outbox).
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { createWasmExecutor } from '../../src/lib/local-db/wasm-executor'
import { migrate, MIGRATIONS } from '../../src/lib/local-db/migrations'
import type { SqlExecutor } from '../../src/lib/local-db/executor'

let db: SqlExecutor

beforeEach(async () => {
  db = await createWasmExecutor({ storage: 'memory' })
  await migrate(db)
})

const failure = async (run: () => Promise<unknown>) => {
  try {
    await run()
    return null
  } catch (error) {
    return error instanceof Error ? error.message : String(error)
  }
}

const insertEntry = (values: Partial<Record<string, string | number | null>> = {}) => {
  const row = {
    id: crypto.randomUUID(),
    owner_id: null,
    logged_at: '2026-12-24T10:00:00.000Z',
    place_kind: 'home',
    location_id: null,
    location_label: null,
    sync_state: 'local',
    deleted_at: null,
    server_seq: null,
    created_at: '2026-12-24T10:00:00.000Z',
    ...values,
  }
  const keys = Object.keys(row)
  return db.execute(
    `insert into local_entry (${keys.join(', ')}) values (${keys.map(() => '?').join(', ')})`,
    Object.values(row),
  )
}

describe('the executor', () => {
  test('binds parameters, returns rows as objects, and reports rows affected', async () => {
    await db.execute('create table probe (id integer primary key, name text)')
    const inserted = await db.execute('insert into probe (name) values (?)', ['a'])
    expect(inserted.rowsAffected).toBe(1)
    expect(await db.select('select id, name from probe where name = ?', ['a'])).toEqual([
      { id: 1, name: 'a' },
    ])
    expect((await db.execute('delete from probe where name = ?', ['a'])).rowsAffected).toBe(1)
  })
})

describe('migrations', () => {
  test('create the four tables', async () => {
    const tables = await db.select<{ name: string }>(
      "select name from sqlite_master where type = 'table' order by name",
    )
    const names = tables.map((t) => t.name)
    for (const table of ['local_entry', 'sync_meta', 'activity_outbox', 'app_setting'])
      expect(names).toContain(table)
  })

  test('are recorded, and running them again changes nothing', async () => {
    await migrate(db)
    const rows = await db.select<{ version: number }>(
      'select version from schema_migrations order by version',
    )
    expect(rows.map((r) => r.version)).toEqual(MIGRATIONS.map((m) => m.version))
  })
})

describe('local_entry', () => {
  test('accepts a signed-out entry and a signed-in entry', async () => {
    expect(await failure(() => insertEntry())).toBeNull()
    expect(
      await failure(() => insertEntry({ owner_id: 'user-1', sync_state: 'pending' })),
    ).toBeNull()
    expect(
      await failure(() =>
        insertEntry({ owner_id: 'user-1', sync_state: 'synced', server_seq: 12 }),
      ),
    ).toBeNull()
  })

  test('local_entry.sync_state only takes local, pending, or synced', async () => {
    expect(
      await failure(() => insertEntry({ owner_id: 'user-1', sync_state: 'sent' })),
    ).not.toBeNull()
  })

  test('an entry with no owner is local, and an owned entry is not (local_entry.owner_id)', async () => {
    expect(
      await failure(() => insertEntry({ owner_id: null, sync_state: 'pending' })),
    ).not.toBeNull()
    expect(
      await failure(() => insertEntry({ owner_id: 'user-1', sync_state: 'local' })),
    ).not.toBeNull()
  })

  test('local_entry.location_id is required exactly when local_entry.place_kind is location', async () => {
    const id = crypto.randomUUID()
    expect(
      await failure(() =>
        insertEntry({ place_kind: 'location', location_id: id, location_label: 'Mall' }),
      ),
    ).toBeNull()
    expect(
      await failure(() => insertEntry({ place_kind: 'location', location_id: null })),
    ).not.toBeNull()
    expect(await failure(() => insertEntry({ place_kind: 'home', location_id: id }))).not.toBeNull()
    expect(
      await failure(() => insertEntry({ place_kind: 'unpinned', location_id: id })),
    ).not.toBeNull()
    expect(await failure(() => insertEntry({ place_kind: 'office' }))).not.toBeNull()
  })

  test('local_entry.id is the primary key', async () => {
    const id = crypto.randomUUID()
    expect(await failure(() => insertEntry({ id }))).toBeNull()
    expect(await failure(() => insertEntry({ id }))).not.toBeNull()
  })
})

describe('activity_outbox', () => {
  test('there is one row per day, and sent is 0 or 1 (activity_outbox.day, activity_outbox.sent)', async () => {
    const add = (sent: number) =>
      db.execute('insert into activity_outbox (day, occurred_at, sent) values (?, ?, ?)', [
        '2026-12-24',
        '2026-12-24T10:00:00.000Z',
        sent,
      ])
    expect(await failure(() => add(0))).toBeNull()
    expect(await failure(() => add(0))).not.toBeNull()
    expect(
      await failure(() =>
        db.execute('insert into activity_outbox (day, occurred_at, sent) values (?, ?, ?)', [
          '2026-12-25',
          'x',
          2,
        ]),
      ),
    ).not.toBeNull()
  })
})

describe('the Tauri executor', () => {
  test('opens the database once and forwards statements and parameters', async () => {
    const execute = vi.fn().mockResolvedValue({ rowsAffected: 1, lastInsertId: 7 })
    const select = vi.fn().mockResolvedValue([{ a: 1 }])
    const load = vi.fn().mockResolvedValue({ execute, select })
    vi.doMock('@tauri-apps/plugin-sql', () => ({ default: { load } }))
    const { createTauriExecutor } = await import('../../src/lib/local-db/tauri-executor')
    const executor = createTauriExecutor('sqlite:poopal.db')
    expect(await executor.execute('delete from t where a = ?', [1])).toEqual({ rowsAffected: 1 })
    expect(await executor.select('select * from t where a = ?', [1])).toEqual([{ a: 1 }])
    expect(load).toHaveBeenCalledTimes(1)
    expect(load).toHaveBeenCalledWith('sqlite:poopal.db')
    expect(execute).toHaveBeenCalledWith('delete from t where a = ?', [1])
    expect(select).toHaveBeenCalledWith('select * from t where a = ?', [1])
  })
})
