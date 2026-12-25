// Keeps a signed-in user's entries in step with their account (FR-025). The device database is the source
// the screens read, so saving never waits for the network. This engine sends what is pending and pulls
// what other devices did. See research.md section 2.3.
import { type EntryChange } from '@poopal/shared'
import { ApiError, NetworkError } from '../api-client'
import type { SqlExecutor } from '../local-db/executor'
import {
  applyServerDelete,
  applyServerEntry,
  countPending,
  getMeta,
  markPushed,
  pendingRows,
  removeRow,
  setMeta,
} from '../local-db/sync-repo'
import type { NetworkMonitor } from '../network'

export interface SyncApi {
  get<T>(path: string): Promise<T>
  put<T>(path: string, body?: unknown): Promise<T>
  delete<T>(path: string): Promise<T>
}

export interface SyncDeps {
  db: SqlExecutor
  api: SyncApi
  /** The signed-in user's id, or null when signed out. */
  owner: () => string | null
  network: Pick<NetworkMonitor, 'isOnline' | 'subscribe'>
  /** Called when the entries on the device changed because of a sync. */
  onChanged?: () => void
}

const PAGE = 200

export function createSyncEngine(deps: SyncDeps) {
  let running: Promise<void> | null = null
  let again = false

  /** Sends the pending entries one by one. Returns false when the network or the session stopped it. */
  async function push(owner: string): Promise<{ ok: boolean; changed: boolean }> {
    let changed = false
    for (const row of await pendingRows(deps.db, owner)) {
      try {
        if (row.deleted) {
          await deps.api.delete(`/v1/entries/${row.id}`)
          await removeRow(deps.db, row.id)
        } else {
          await deps.api.put(`/v1/entries/${row.id}`, {
            loggedAt: row.loggedAt,
            placeKind: row.placeKind,
            locationId: row.locationId,
          })
          await markPushed(deps.db, row.id)
        }
        changed = true
      } catch (error) {
        if (error instanceof NetworkError) return { ok: false, changed }
        if (error instanceof ApiError && error.status === 401) return { ok: false, changed }
        // Any other answer is about this one entry. It stays pending and the rest carry on.
      }
    }
    return { ok: true, changed }
  }

  async function apply(owner: string, change: EntryChange) {
    if (change.deleted || !change.entry) await applyServerDelete(deps.db, owner, change.id)
    else await applyServerEntry(deps.db, owner, change.entry, change.seq)
  }

  async function pull(owner: string): Promise<boolean> {
    const key = `entries_cursor:${owner}`
    let cursor = Number((await getMeta(deps.db, key)) ?? 0)
    let changed = false
    try {
      for (;;) {
        const page = await deps.api.get<{ items: EntryChange[]; cursor: number; hasMore: boolean }>(
          `/v1/entries/changes?since=${cursor}&limit=${PAGE}`,
        )
        for (const change of page.items) await apply(owner, change)
        if (page.items.length > 0) changed = true
        cursor = page.cursor
        await setMeta(deps.db, key, String(cursor))
        if (!page.hasMore) break
      }
    } catch (error) {
      if (!(error instanceof NetworkError) && !(error instanceof ApiError)) throw error
    }
    return changed
  }

  async function run() {
    const owner = deps.owner()
    if (!owner || !deps.network.isOnline()) return
    const pushed = await push(owner)
    if (!pushed.ok) {
      if (pushed.changed) deps.onChanged?.()
      return
    }
    const pulled = await pull(owner)
    if (pushed.changed || pulled) deps.onChanged?.()
  }

  return {
    /**
     * Sends then pulls. Requests that arrive during a run share it, and cause one more pass afterwards,
     * because what they were waiting for (the network, a new entry) may have come after the run began.
     */
    sync(): Promise<void> {
      if (running) {
        again = true
        return running
      }
      running = (async () => {
        do {
          again = false
          await run()
        } while (again)
      })().finally(() => {
        running = null
      })
      return running
    },
    /** How many entries still have to reach the account. The sign-out warning uses it. */
    async pendingCount(): Promise<number> {
      const owner = deps.owner()
      return owner ? countPending(deps.db, owner) : 0
    },
    /** The server says entries changed on another device. */
    entriesChanged() {
      void this.sync()
    },
    /** Syncs now and every time the network comes back. Call the returned function to stop. */
    start(): () => void {
      void this.sync()
      return deps.network.subscribe((online) => {
        if (online) void this.sync()
      })
    },
  }
}

export type SyncEngine = ReturnType<typeof createSyncEngine>
