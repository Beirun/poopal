import type { ListItem, LocationDetails, VoteChoice, VoteResult } from '@poopal/shared'
import { computed, ref, watch } from 'vue'
import { ApiError } from '@/lib/api-client'
import { listVersion, voteCount } from '@/lib/locations-signal'
import { services } from '@/lib/services'
import { withVote } from './votes'

export type ListStatus = 'idle' | 'loading' | 'ready' | 'offline'
export type ListDetailsProblem = 'loading' | 'gone' | 'offline' | null

const PAGE_SIZE = 50
const MAX_PAGE = 100

type Page = { items: ListItem[]; nextCursor: string | null }

const pageUrl = (limit: number, cursor?: string | null) =>
  `/v1/locations/list?limit=${limit}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`

/**
 * The locations list and the details of one row. It loads only while the drawer is open, keeps the rows on
 * screen while it refreshes, and refreshes by itself when the server says a location changed (FR-052).
 */
export function useLocationsList() {
  const items = ref<ListItem[]>([])
  const status = ref<ListStatus>('idle')
  const nextCursor = ref<string | null>(null)
  const loadingMore = ref(false)
  const moreFailed = ref(false)
  const selectedId = ref<string | null>(null)
  const details = ref<LocationDetails | null>(null)
  const detailsProblem = ref<ListDetailsProblem>(null)
  /** The last vote could not be saved, so the list shows a banner (FR-052d). */
  const voteError = ref(false)

  let active = false
  // Each load or selection gets a number, so an answer that arrives after the user moved on is dropped.
  let listToken = 0
  let detailsToken = 0

  const hasMore = computed(() => nextCursor.value !== null)

  async function open() {
    active = true
    const mine = ++listToken
    // Never show the previous visit's rows: the person signed in may have changed.
    items.value = []
    nextCursor.value = null
    moreFailed.value = false
    status.value = 'loading'
    try {
      const page = await services().api.get<Page>(pageUrl(PAGE_SIZE))
      if (mine !== listToken) return
      items.value = page.items
      nextCursor.value = page.nextCursor
      status.value = 'ready'
    } catch {
      if (mine !== listToken) return
      status.value = 'offline'
    }
  }

  async function loadMore() {
    const cursor = nextCursor.value
    if (!cursor || loadingMore.value) return
    const mine = listToken
    loadingMore.value = true
    moreFailed.value = false
    try {
      const page = await services().api.get<Page>(pageUrl(PAGE_SIZE, cursor))
      if (mine !== listToken) return
      const known = new Set(items.value.map((i) => i.id))
      items.value = [...items.value, ...page.items.filter((i) => !known.has(i.id))]
      nextCursor.value = page.nextCursor
    } catch {
      if (mine === listToken) moreFailed.value = true
    } finally {
      loadingMore.value = false
    }
  }

  /** Fetches the list again from the start, as many rows as are on screen, and swaps them in. */
  async function refresh() {
    if (!active) return
    const mine = ++listToken
    const limit = Math.min(MAX_PAGE, Math.max(PAGE_SIZE, items.value.length))
    try {
      const page = await services().api.get<Page>(pageUrl(limit))
      if (mine !== listToken) return
      items.value = page.items
      nextCursor.value = page.nextCursor
      moreFailed.value = false
      status.value = 'ready'
    } catch {
      // Keep what is on screen. The next change or a reopen will try again.
    }
    if (selectedId.value) void loadDetails(selectedId.value, true)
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

  /**
   * A decision this device just made: the suggestion leaves the list at once (FR-049), before the server's
   * own announcement arrives. Open details stay until the user goes back.
   */
  function applyDecision(decided: LocationDetails) {
    items.value = items.value.filter((i) => i.id !== decided.id)
    if (selectedId.value === decided.id) details.value = decided
  }

  const replaceItem = (id: string, change: (item: ListItem) => ListItem) => {
    items.value = items.value.map((i) => (i.id === id ? change(i) : i))
  }

  /**
   * Sends a vote. The row changes at once, then takes the server's answer. If the vote cannot be saved, the
   * row goes back to what it was and a banner says so; if the suggestion was decided meanwhile, the list
   * is read again so the row shows the decision.
   */
  async function vote(id: string, choice: VoteChoice) {
    const before = items.value.find((i) => i.id === id)
    if (!before) return
    voteError.value = false
    replaceItem(id, (i) => withVote(i, choice))
    try {
      const result = await services().api.put<VoteResult>(`/v1/locations/${id}/vote`, {
        vote: choice,
      })
      replaceItem(id, (i) => ({ ...i, voteCount: result.voteCount, myVote: result.myVote }))
    } catch (error) {
      replaceItem(id, (i) => ({ ...i, voteCount: before.voteCount, myVote: before.myVote }))
      const code = (error as { code?: string }).code
      if (code === 'already_decided' || code === 'not_found') void refresh()
      else voteError.value = true
    }
  }

  function dismissVoteError() {
    voteError.value = false
  }

  function back() {
    detailsToken++
    selectedId.value = null
    details.value = null
    detailsProblem.value = null
  }

  function close() {
    active = false
    listToken++
    items.value = []
    nextCursor.value = null
    moreFailed.value = false
    loadingMore.value = false
    status.value = 'idle'
    voteError.value = false
    back()
  }

  watch(listVersion, () => void refresh())
  // Someone voted: only the count changes, and this user's own vote stays as it is.
  watch(voteCount, (latest) => {
    if (latest && active) replaceItem(latest.id, (i) => ({ ...i, voteCount: latest.voteCount }))
  })

  return {
    items,
    status,
    hasMore,
    loadingMore,
    moreFailed,
    selectedId,
    details,
    detailsProblem,
    open,
    loadMore,
    refresh,
    applyDecision,
    voteError,
    vote,
    dismissVoteError,
    select,
    back,
    close,
  }
}
