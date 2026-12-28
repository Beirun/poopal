// Development only: lets the end-to-end tests put data into the on-device database.
// main.ts imports this file only when running the dev server, so it is not part of a production build.
import { toast } from 'vue-sonner'
import { openLocalDb } from './local-db'
import { insertEntry, type Place } from './local-db/entry-repo'

export interface SeedEntry {
  /** An ISO timestamp with an offset. */
  when: string
  place?: { kind: 'home' | 'unpinned' } | { kind: 'location'; locationId: string; label: string }
  owner?: string | null
}

/** The live map, registered by the map screen in development so browser tests can drive it. */
export interface TestMap {
  /** Screen position of a toilet, or null if it is off screen or inside a cluster. */
  pointOf(id: string): { x: number; y: number } | null
  /** The cluster icons and single toilets currently drawn. */
  rendered(): {
    clusters: { count: number; x: number; y: number }[]
    toilets: { id: string; x: number; y: number }[]
  }
  zoom(): number
  center(): { lat: number; lng: number }
  /** The pin drawn on the map: the one being placed, or the one View in Map shows. */
  pin(): { lat: number; lng: number } | null
  setZoom(zoom: number): Promise<void>
  moveTo(lat: number, lng: number, zoom?: number): Promise<void>
}

const maps: { current: TestMap | null } = { current: null }

window.__poopal = {
  /** Shows a toast through the app's own toaster. */
  toast: (message: string) => void toast.success(message),
  map: () => maps.current,
  registerMap: (map: TestMap | null) => {
    maps.current = map
  },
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
