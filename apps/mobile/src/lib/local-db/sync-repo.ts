// The SQL the sync engine needs. Local entries carry a sync state, and `server_seq` is the number the
// server gave the entry: null while the server may not have it, and 0 once it has it but the number is
// not known yet (it arrives with the next pull).
import type { Entry, PlaceKind } from '@poopal/shared'
import type { SqlExecutor } from './executor'

export interface PendingRow {
  id: string
  loggedAt: string
  placeKind: PlaceKind
  locationId: string | null
  deleted: boolean
  serverSeq: number | null
}

export async function pendingRows(db: SqlExecutor, owner: string): Promise<PendingRow[]> {
  const rows = await db.select<{
    id: string
    logged_at: string
    place_kind: PlaceKind
    location_id: string | null
    deleted_at: string | null
    server_seq: number | null
  }>(
    "select id, logged_at, place_kind, location_id, deleted_at, server_seq from local_entry where owner_id = ? and sync_state = 'pending' order by created_at asc",
    [owner],
  )
  return rows.map((row) => ({
    id: row.id,
    loggedAt: row.logged_at,
    placeKind: row.place_kind,
    locationId: row.location_id,
    deleted: row.deleted_at !== null,
    serverSeq: row.server_seq,
  }))
}

export async function countPending(db: SqlExecutor, owner: string): Promise<number> {
  const rows = await db.select<{ n: number }>(
    "select count(*) as n from local_entry where owner_id = ? and sync_state = 'pending'",
    [owner],
  )
  return rows[0]?.n ?? 0
}

export const markPushed = (db: SqlExecutor, id: string) =>
  db.execute(
    "update local_entry set sync_state = 'synced', server_seq = coalesce(server_seq, 0) where id = ? and deleted_at is null",
    [id],
  )

export const removeRow = (db: SqlExecutor, id: string) =>
  db.execute('delete from local_entry where id = ?', [id])

/** Adds an entry another device made, or marks ours as known to the server. Never undoes a delete made here. */
export async function applyServerEntry(
  db: SqlExecutor,
  owner: string,
  entry: Entry,
  seq: number,
): Promise<void> {
  const existing = await db.select<{ deleted_at: string | null }>(
    'select deleted_at from local_entry where id = ? and owner_id = ?',
    [entry.id, owner],
  )
  const row = existing[0]
  if (!row) {
    const taken = await db.select('select 1 from local_entry where id = ?', [entry.id])
    if (taken.length > 0) return
    await db.execute(
      "insert into local_entry (id, owner_id, logged_at, place_kind, location_id, location_label, sync_state, deleted_at, server_seq, created_at) values (?, ?, ?, ?, ?, null, 'synced', null, ?, ?)",
      [
        entry.id,
        owner,
        entry.loggedAt,
        entry.placeKind,
        entry.locationId ?? null,
        seq,
        new Date().toISOString(),
      ],
    )
    return
  }
  if (row.deleted_at !== null) return
  await db.execute(
    "update local_entry set server_seq = ?, sync_state = 'synced' where id = ? and owner_id = ?",
    [seq, entry.id, owner],
  )
}

export const applyServerDelete = (db: SqlExecutor, owner: string, id: string) =>
  db.execute('delete from local_entry where id = ? and owner_id = ?', [id, owner])

export async function getMeta(db: SqlExecutor, key: string): Promise<string | null> {
  const rows = await db.select<{ value: string }>('select value from sync_meta where key = ?', [
    key,
  ])
  return rows[0]?.value ?? null
}

export const setMeta = (db: SqlExecutor, key: string, value: string) =>
  db.execute(
    'insert into sync_meta (key, value) values (?, ?) on conflict (key) do update set value = excluded.value',
    [key, value],
  )
