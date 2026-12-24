// Starts and stops the background work that depends on who is signed in: the sync engine and the event
// stream. Call startSyncRuntime once when the app boots.
import type { QueryClient } from '@tanstack/vue-query'
import { watch } from 'vue'
import type { useSessionStore } from '@/features/auth/session'
import { createActivity, pageVisibility } from '../activity'
import { systemClock } from '../clock'
import { openLocalDb } from '../local-db'
import { network } from '../network'
import { invalidateOnEvents } from '../query'
import { createRealtimeClient } from '../realtime'
import { API_BASE_URL, services } from '../services'
import { createSyncEngine, type SyncEngine } from './sync-engine'

let active: SyncEngine | null = null

/** Asks for a sync now, for example right after an entry is saved. Does nothing while signed out. */
export function syncNow() {
  void active?.sync()
}

/** Sends and pulls now, and resolves when that is done or after a few seconds, whichever is first. */
export async function syncAndWait(maxMs = 4000): Promise<void> {
  if (!active) return
  await Promise.race([active.sync(), new Promise<void>((resolve) => setTimeout(resolve, maxMs))])
}

export function startSyncRuntime(options: {
  session: ReturnType<typeof useSessionStore>
  queryClient: QueryClient
  /** Called when a sync changed the entries on the device, so open screens reload. */
  onEntriesChanged: () => void
}) {
  const { session } = options
  const handlers = invalidateOnEvents(
    options.queryClient,
    () => active?.entriesChanged(),
    (quota) => session.applyQuota(quota),
  )
  const realtime = createRealtimeClient({
    baseUrl: API_BASE_URL,
    tokenStorage: services().tokenStorage,
    onEvent: (type, data) => handlers.onEvent(type, data),
    onReconnect: () => handlers.onReconnect(),
  })

  let stopEngine = () => {}
  let stopActivity = () => {}
  watch(
    () => session.user?.id ?? null,
    async (userId) => {
      stopEngine()
      stopEngine = () => {}
      stopActivity()
      stopActivity = () => {}
      active = null
      if (userId) {
        const db = await openLocalDb()
        const engine = createSyncEngine({
          db,
          api: services().api,
          owner: () => session.user?.id ?? null,
          network: network(),
          onChanged: options.onEntriesChanged,
        })
        active = engine
        stopEngine = engine.start()
        // Signing in, opening the app, and coming back to it each count the person as active today (FR-066).
        stopActivity = createActivity({
          db,
          api: services().api,
          owner: () => session.user?.id ?? null,
          clock: systemClock,
          network: network(),
          visibility: pageVisibility,
        }).start()
      }
      // The stream carries different events for a signed-in user, so reconnect with the new token.
      realtime.restart()
    },
    { immediate: true },
  )
  realtime.start()

  return () => {
    stopEngine()
    stopActivity()
    realtime.stop()
    active = null
  }
}
