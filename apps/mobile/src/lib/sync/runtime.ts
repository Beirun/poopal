// Starts and stops the background work that depends on who is signed in: the sync engine and the event
// stream. Call startSyncRuntime once when the app boots.
import type { QueryClient } from '@tanstack/vue-query'
import { watch } from 'vue'
import type { useSessionStore } from '@/features/auth/session'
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
  watch(
    () => session.user?.id ?? null,
    async (userId) => {
      stopEngine()
      stopEngine = () => {}
      active = null
      if (userId) {
        const engine = createSyncEngine({
          db: await openLocalDb(),
          api: services().api,
          owner: () => session.user?.id ?? null,
          network: network(),
          onChanged: options.onEntriesChanged,
        })
        active = engine
        stopEngine = engine.start()
      }
      // The stream carries different events for a signed-in user, so reconnect with the new token.
      realtime.restart()
    },
    { immediate: true },
  )
  realtime.start()

  return () => {
    stopEngine()
    realtime.stop()
    active = null
  }
}
