// What happens to the entries on the device when someone signs in or out (FR-026, FR-076; SC-004).
//
// Signed out, entries have no owner and stay on the device. Signing in as a regular user hands them to the
// account, and the sync engine then sends each one once (they keep their ids, so a repeat is harmless).
// Signing out removes the account's entries from the device, so the next person sees only what was made
// while signed out.
import type { SqlExecutor } from '../local-db/executor'

/**
 * Gives every entry made while signed out to this user, waiting to be sent. Returns how many it moved.
 * Running it again finds nothing more, so entries are never added twice.
 */
export async function carryOverLocalEntries(db: SqlExecutor, userId: string): Promise<number> {
  // An unowned entry that was removed has nothing left to carry.
  await db.execute('delete from local_entry where owner_id is null and deleted_at is not null')
  const result = await db.execute(
    "update local_entry set owner_id = ?, sync_state = 'pending' where owner_id is null",
    [userId],
  )
  return result.rowsAffected
}

/**
 * Removes this account's entries from the device, and forgets where the last pull stopped, so signing in
 * again fetches everything from the account. Entries made while signed out stay.
 */
export async function purgeAccountData(db: SqlExecutor, userId: string): Promise<void> {
  await db.execute('delete from local_entry where owner_id = ?', [userId])
  await db.execute('delete from sync_meta where key = ?', [`entries_cursor:${userId}`])
}
