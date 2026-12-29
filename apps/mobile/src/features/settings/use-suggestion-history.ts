import type { LocationDetails, SuggestionItem } from '@poopal/shared'
import { ref, watch } from 'vue'
import { ApiError } from '@/lib/api-client'
import { listVersion } from '@/lib/locations-signal'
import { services } from '@/lib/services'

export type HistoryStatus = 'loading' | 'ready' | 'offline'
export type HistoryDetailsProblem = 'loading' | 'gone' | 'offline' | null

/**
 * The signed-in user's own suggestions for Suggestion History, and the details of one of them (FR-052e,
 * FR-052g). It reads them again by itself when the server says a suggestion was made or decided (FR-052).
 */
export function useSuggestionHistory() {
  const items = ref<SuggestionItem[]>([])
  const status = ref<HistoryStatus>('loading')
  const selectedId = ref<string | null>(null)
  const details = ref<LocationDetails | null>(null)
  const detailsProblem = ref<HistoryDetailsProblem>(null)
  let listToken = 0
  let detailsToken = 0

  async function load(quiet = false) {
    const mine = ++listToken
    if (!quiet) status.value = 'loading'
    try {
      const page = await services().api.get<{ items: SuggestionItem[] }>('/v1/me/suggestions')
      if (mine !== listToken) return
      items.value = page.items
      status.value = 'ready'
    } catch {
      if (mine === listToken && !quiet) status.value = 'offline'
    }
  }

  async function loadDetails(id: string, quiet = false) {
    const mine = ++detailsToken
    if (!quiet) {
      details.value = null
      detailsProblem.value = 'loading'
    }
    try {
      const found = await services().api.get<LocationDetails>(`/v1/locations/${id}`)
      if (mine !== detailsToken) return
      details.value = found
      detailsProblem.value = null
    } catch (error) {
      if (mine !== detailsToken || quiet) return
      const gone =
        (error instanceof ApiError && error.status === 404) ||
        (error as { code?: string }).code === 'not_found'
      detailsProblem.value = gone ? 'gone' : 'offline'
    }
  }

  async function select(id: string) {
    selectedId.value = id
    await loadDetails(id)
  }

  function back() {
    detailsToken++
    selectedId.value = null
    details.value = null
    detailsProblem.value = null
  }

  watch(listVersion, () => {
    void load(true)
    if (selectedId.value) void loadDetails(selectedId.value, true)
  })

  return { items, status, selectedId, details, detailsProblem, load, select, back }
}
