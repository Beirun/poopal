// Does this device hold a live entry at a toilet for the viewer? One of the two sources for the "entered
// here" icon. The other is the server's `viewerHasEntered`. See research.md section 8.
import type { SqlExecutor } from './executor'

/**
 * True when the viewer (a signed-in user, or null for someone signed out) has at least one entry here that
 * is not deleted. Entries still waiting to be sent count, so the icon is right straight after saving.
 */
export async function localEntryAt(
  db: SqlExecutor,
  owner: string | null,
  locationId: string,
): Promise<boolean> {
  const rows = await db.select(
    "select 1 from local_entry where owner_id is ? and location_id = ? and place_kind = 'location' and deleted_at is null limit 1",
    [owner, locationId],
  )
  return rows.length > 0
}

/**
 * The icon is active when the server or this device says the viewer has an entry here. It is always
 * grayed out for an admin, who has no personal tracking (FR-035).
 */
export function hasEnteredHere(input: {
  serverSays: boolean | undefined
  localEntry: boolean
  isAdmin: boolean
}): boolean {
  if (input.isAdmin) return false
  return input.serverSays === true || input.localEntry
}
