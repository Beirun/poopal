import { QueryClient, type QueryKey } from '@tanstack/vue-query'
import { notifyListChanged, notifyLocationsChanged, notifyVoteCount } from './locations-signal'
import type { RealtimeClient } from './realtime'

/** One shared cache for server data. Entries live on the device and sync separately. */
export function createQueryClient() {
  return new QueryClient({
    defaultOptions: { queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false } },
  })
}

/**
 * Which cached server data an event makes stale. `entries.changed` is handled by the sync engine,
 * which pulls from the entries feed, so it refreshes no query.
 */
export function invalidationsFor(type: string): QueryKey[] {
  switch (type) {
    case 'location.approved':
      return [['locations']]
    case 'location.submitted':
      return [['locations', 'list'], ['me'], ['admin']]
    case 'location.decided':
      return [['locations', 'list'], ['locations'], ['me'], ['admin']]
    case 'quota.changed':
      return [['me']]
    default:
      return []
  }
}

/** Refreshes cached data when the server says it changed, and after every reconnect. */
export function invalidateOnEvents(
  queryClient: QueryClient,
  onEntriesChanged?: () => void,
  onQuotaChanged?: (quota: unknown) => void,
) {
  return {
    onEvent(type: string, data?: unknown) {
      if (type === 'entries.changed') onEntriesChanged?.()
      if (type === 'quota.changed') onQuotaChanged?.(data)
      if (type === 'location.approved' || type === 'location.decided') notifyLocationsChanged()
      if (type === 'location.submitted') notifyListChanged()
      if (type === 'location.voted') {
        const vote = data as { id?: unknown; voteCount?: unknown } | undefined
        if (typeof vote?.id === 'string' && Number.isInteger(vote.voteCount))
          notifyVoteCount(vote.id, vote.voteCount as number)
      }
      for (const key of invalidationsFor(type))
        void queryClient.invalidateQueries({ queryKey: key })
    },
    onReconnect() {
      notifyLocationsChanged()
      for (const key of [['locations'], ['me'], ['admin']])
        void queryClient.invalidateQueries({ queryKey: key })
      onEntriesChanged?.()
    },
  }
}

export type { RealtimeClient }
