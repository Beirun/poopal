import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { listVersion } from '@/lib/locations-signal'
import { services } from '@/lib/services'

export type Granularity = 'day' | 'month' | 'year'
export const GRANULARITIES: readonly Granularity[] = ['day', 'month', 'year']
export const GRANULARITY_LABELS: Record<Granularity, string> = {
  day: 'Per day',
  month: 'Per month',
  year: 'Per year',
}

export interface SeriesPoint {
  period: string
  value: number
}
export interface Summary {
  activeUsersToday: number
  newUsersToday: number
  totalLocations: number
  pendingLocations: number
  asOf: string
}
type Kind = 'registered-users' | 'active-users'

/** How often the figures are fetched again while the Dashboard is open (FR-068). */
export const REFRESH_MS = 30_000

/**
 * The admin Dashboard's figures. It reads the four counts and both charts, asks again every 30 seconds and
 * whenever a suggestion is added or decided, and keeps the old figures on screen if a refresh fails.
 */
export function useAdminAnalytics() {
  const summary = ref<Summary | null>(null)
  const registered = ref<SeriesPoint[] | null>(null)
  const active = ref<SeriesPoint[] | null>(null)
  const registeredView = ref<Granularity>('day')
  const activeView = ref<Granularity>('day')
  /** Set only when there is nothing to show. A failed refresh does not hide figures already shown. */
  const problem = ref<'offline' | null>(null)

  const api = () => services().api
  // The latest answer for each chart wins, so choosing a view quickly cannot show an older one.
  const tokens = { registered: 0, active: 0 }

  async function loadSummary() {
    try {
      summary.value = await api().get<Summary>('/v1/admin/analytics/summary')
      return true
    } catch {
      return false
    }
  }

  async function loadSeries(kind: Kind, view: Granularity) {
    const key = kind === 'registered-users' ? 'registered' : 'active'
    const mine = ++tokens[key]
    try {
      const body = await api().get<{ points: SeriesPoint[] }>(
        `/v1/admin/analytics/${kind}?granularity=${view}`,
      )
      if (mine !== tokens[key]) return true
      ;(kind === 'registered-users' ? registered : active).value = body.points
      return true
    } catch {
      return false
    }
  }

  async function refresh() {
    const results = await Promise.all([
      loadSummary(),
      loadSeries('registered-users', registeredView.value),
      loadSeries('active-users', activeView.value),
    ])
    const nothingShown =
      summary.value === null || registered.value === null || active.value === null
    problem.value = results.includes(false) && nothingShown ? 'offline' : null
  }

  async function choose(kind: 'registered' | 'active', view: Granularity) {
    if (kind === 'registered') registeredView.value = view
    else activeView.value = view
    const ok = await loadSeries(kind === 'registered' ? 'registered-users' : 'active-users', view)
    if (!ok && (kind === 'registered' ? registered : active).value === null)
      problem.value = 'offline'
  }

  let timer: ReturnType<typeof setInterval> | null = null
  onMounted(() => {
    void refresh()
    timer = setInterval(() => void refresh(), REFRESH_MS)
  })
  onBeforeUnmount(() => {
    if (timer) clearInterval(timer)
    timer = null
  })
  // A suggestion was added or decided: the counts change now, not at the next tick.
  watch(listVersion, () => void loadSummary())

  return { summary, registered, active, registeredView, activeView, problem, refresh, choose }
}
