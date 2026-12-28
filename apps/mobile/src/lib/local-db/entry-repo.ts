// Entries on the device. The Dashboard reads from here, signed in or not (research.md section 2.3).
import type { PlaceKind, SyncState } from '@poopal/shared'
import type { SqlExecutor } from './executor'

export interface LocalEntry {
  id: string
  /** Null for entries made while signed out. */
  owner: string | null
  loggedAt: Date
  placeKind: PlaceKind
  locationId: string | null
  locationLabel: string | null
  syncState: SyncState
  serverSeq: number | null
}

export type Place =
  { kind: 'home' | 'unpinned' } | { kind: 'location'; locationId: string; label: string }

export interface NewLocalEntry {
  id?: string
  owner: string | null
  loggedAt: Date
  place: Place
  createdAt?: Date
}

export interface EntryFilter {
  owner: string | null
  /** Half open: includes `start`, leaves out `end`. */
  period?: { start: Date; end: Date }
}

interface Row {
  id: string
  owner_id: string | null
  logged_at: string
  place_kind: PlaceKind
  location_id: string | null
  location_label: string | null
  sync_state: SyncState
  server_seq: number | null
}

const toEntry = (row: Row): LocalEntry => ({
  id: row.id,
  owner: row.owner_id,
  loggedAt: new Date(row.logged_at),
  placeKind: row.place_kind,
  locationId: row.location_id,
  locationLabel: row.location_label,
  syncState: row.sync_state,
  serverSeq: row.server_seq,
})

const COLUMNS =
  'id, owner_id, logged_at, place_kind, location_id, location_label, sync_state, server_seq'

/** `owner_id is ?` matches a null owner as well as a user id. */
function where(filter: EntryFilter) {
  const clauses = ['owner_id is ?', 'deleted_at is null']
  const params: (string | null)[] = [filter.owner]
  if (filter.period) {
    clauses.push('logged_at >= ?', 'logged_at < ?')
    params.push(filter.period.start.toISOString(), filter.period.end.toISOString())
  }
  return { sql: clauses.join(' and '), params }
}

/** Saves an entry. A signed-out entry is local. A signed-in one waits to be sent. */
export async function insertEntry(db: SqlExecutor, input: NewLocalEntry): Promise<LocalEntry> {
  const id = input.id ?? crypto.randomUUID()
  const place = input.place
  const row: Row = {
    id,
    owner_id: input.owner,
    logged_at: input.loggedAt.toISOString(),
    place_kind: place.kind,
    location_id: place.kind === 'location' ? place.locationId : null,
    location_label: place.kind === 'location' ? place.label : null,
    sync_state: input.owner === null ? 'local' : 'pending',
    server_seq: null,
  }
  await db.execute(
    `insert into local_entry (${COLUMNS}, created_at) values (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      row.id,
      row.owner_id,
      row.logged_at,
      row.place_kind,
      row.location_id,
      row.location_label,
      row.sync_state,
      row.server_seq,
      (input.createdAt ?? new Date()).toISOString(),
    ],
  )
  return toEntry(row)
}

/** Entries that are not deleted, newest first. With `limit`, only that many. */
export async function listEntries(
  db: SqlExecutor,
  filter: EntryFilter,
  options: { limit?: number } = {},
): Promise<LocalEntry[]> {
  const { sql, params } = where(filter)
  const limit =
    options.limit === undefined ? '' : ` limit ${Math.max(0, Math.floor(options.limit))}`
  const rows = await db.select<Row>(
    `select ${COLUMNS} from local_entry where ${sql} order by logged_at desc, created_at desc${limit}`,
    params,
  )
  return rows.map(toEntry)
}

export async function countEntries(db: SqlExecutor, filter: EntryFilter): Promise<number> {
  const { sql, params } = where(filter)
  const rows = await db.select<{ n: number }>(
    `select count(*) as n from local_entry where ${sql}`,
    params,
  )
  return rows[0]?.n ?? 0
}

/**
 * Deletes an entry. Anything the server never received is removed outright (FR-025). An entry the server
 * already has is only marked, so the delete can be sent later.
 */
export async function deleteEntry(
  db: SqlExecutor,
  id: string,
  owner: string | null,
): Promise<'removed' | 'marked' | 'missing'> {
  const rows = await db.select<{ server_seq: number | null }>(
    'select server_seq from local_entry where id = ? and owner_id is ? and deleted_at is null',
    [id, owner],
  )
  const row = rows[0]
  if (!row) return 'missing'
  if (owner === null || row.server_seq === null) {
    await db.execute('delete from local_entry where id = ?', [id])
    return 'removed'
  }
  await db.execute("update local_entry set deleted_at = ?, sync_state = 'pending' where id = ?", [
    new Date().toISOString(),
    id,
  ])
  return 'marked'
}
