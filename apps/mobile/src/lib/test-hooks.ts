// Development only: lets the end-to-end tests put data into the on-device database.
// main.ts imports this file only when running the dev server, so it is not part of a production build.
import { openLocalDb } from './local-db'
import { insertEntry, type Place } from './local-db/entry-repo'

export interface SeedEntry {
  /** An ISO timestamp with an offset. */
  when: string
  place?: { kind: 'home' | 'unpinned' } | { kind: 'location'; locationId: string; label: string }
  owner?: string | null
}

window.__poopal = {
  async seed(entries: SeedEntry[]) {
    const db = await openLocalDb()
    for (const entry of entries) {
      await insertEntry(db, {
        owner: entry.owner ?? null,
        loggedAt: new Date(entry.when),
        place: (entry.place ?? { kind: 'home' }) as Place,
      })
    }
  },
  async clear() {
    const db = await openLocalDb()
    await db.execute('delete from local_entry')
  },
}
