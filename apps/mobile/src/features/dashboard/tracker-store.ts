import { format } from 'date-fns'
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { useSessionStore } from '@/features/auth/session'
import { clock } from '@/lib/clock-instance'
import { openLocalDb } from '@/lib/local-db'
import {
  countEntries,
  deleteEntry,
  insertEntry,
  listEntries,
  type LocalEntry,
  type Place,
} from '@/lib/local-db/entry-repo'
import { chartRange, monthRange, type ChartView } from './aggregates'
import { localeFirstDay, resolvePeriod, PRESETS, type PeriodInput } from './period'

const RANGE_MESSAGES = {
  'end-before-start': 'The end date is before the start date.',
  incomplete: '',
} as const

/** The history shows this many of the latest entries; more open the full history drawer (FR-009, FR-009b). */
export const HISTORY_SIZE = 10

/** The tracker Dashboard's state: the period and its count, and the latest entries. */
export const useTrackerStore = defineStore('tracker', () => {
  const session = useSessionStore()
  const key = ref<PeriodInput['key']>('today')
  const from = ref('')
  const to = ref('')
  /** The latest entries for the history, whatever the period (FR-009). One more than shown, to know if there are more. */
  const latest = ref<LocalEntry[]>([])
  /** Every entry, for the full history drawer. Loaded only while it is open (FR-009b). */
  const allEntries = ref<LocalEntry[]>([])
  const fullHistoryOpen = ref(false)
  /** The count of entries inside the period, for the card (FR-007, FR-008). */
  const periodCount = ref(0)
  const loading = ref(false)

  const weekStartsOn = localeFirstDay(
    typeof navigator === 'undefined' ? 'en-US' : navigator.language,
  )

  const input = computed<PeriodInput>(() =>
    key.value === 'custom' ? { key: 'custom', from: from.value, to: to.value } : { key: key.value },
  )
  const period = computed(() => resolvePeriod(input.value, clock().now(), { weekStartsOn }))
  const rangeError = computed(() => (period.value.ok ? '' : RANGE_MESSAGES[period.value.reason]))
  /** The full name of the period over the count; a range shows its dates (FR-007). */
  const label = computed(() => {
    if (key.value !== 'custom') return PRESETS.find((p) => p.key === key.value)?.label ?? ''
    const current = period.value
    if (!current.ok) return 'Pick a range'
    const last = new Date(current.end.getTime() - 1)
    const sameYear = current.start.getFullYear() === last.getFullYear()
    const startText = format(current.start, sameYear ? 'MMM d' : 'MMM d, yyyy')
    return `${startText} to ${format(last, 'MMM d, yyyy')}`
  })
  const count = computed(() => periodCount.value)
  const entries = computed(() => latest.value.slice(0, HISTORY_SIZE))
  /** More entries than the history shows, so it ends with View More (FR-009b). */
  const hasMore = computed(() => latest.value.length > HISTORY_SIZE)
  const owner = computed(() => session.user?.id ?? null)

  // The calendar and the chart read their own ranges, so they keep working when the period is Today. They read
  // the same entries as the card and the history, so they always agree (SC-010).
  const calendarMonth = ref(monthRange(clock().now()))
  const chartView = ref<ChartView>('week')
  const calendarEntries = ref<LocalEntry[]>([])
  const chartEntries = ref<LocalEntry[]>([])
  /** Today, for the calendar and the chart. */
  const today = computed(() => clock().now())
  const weekStart = weekStartsOn

  /** Reloads the entries for the current period, the calendar month, and the chart range. */
  async function refresh() {
    loading.value = true
    try {
      const db = await openLocalDb()
      const current = period.value
      // A range that is not finished leaves the card as it was. The history never follows the period.
      if (current.ok)
        periodCount.value = await countEntries(db, { owner: owner.value, period: current })
      latest.value = await listEntries(db, { owner: owner.value }, { limit: HISTORY_SIZE + 1 })
      if (fullHistoryOpen.value) allEntries.value = await listEntries(db, { owner: owner.value })
      calendarEntries.value = await listEntries(db, {
        owner: owner.value,
        period: calendarMonth.value,
      })
      chartEntries.value = await listEntries(db, {
        owner: owner.value,
        period: chartRange(chartView.value, clock().now(), { weekStartsOn }),
      })
    } finally {
      loading.value = false
    }
  }

  async function showMonth(range: { start: Date; end: Date }) {
    calendarMonth.value = range
    await refresh()
  }

  async function showChartView(view: ChartView) {
    chartView.value = view
    await refresh()
  }

  async function choose(next: PeriodInput['key']) {
    key.value = next
    await refresh()
  }

  async function setRange(nextFrom: string, nextTo: string) {
    from.value = nextFrom
    to.value = nextTo
    await refresh()
  }

  /** Saves an entry for now, at the chosen place, then reloads the lists. Saving never waits for the network. */
  async function addEntry(place: Place) {
    await insertEntry(await openLocalDb(), { owner: owner.value, loggedAt: clock().now(), place })
    await refresh()
  }

  /** Opens or closes the full history drawer, loading every entry while it is open (FR-009b). */
  async function setFullHistory(open: boolean) {
    fullHistoryOpen.value = open
    if (open) await refresh()
    else allEntries.value = []
  }

  async function remove(id: string) {
    await deleteEntry(await openLocalDb(), id, owner.value)
    await refresh()
  }

  return {
    key,
    from,
    to,
    entries,
    hasMore,
    allEntries,
    fullHistoryOpen,
    setFullHistory,
    count,
    label,
    loading,
    rangeError,
    owner,
    refresh,
    choose,
    setRange,
    showMonth,
    showChartView,
    calendarEntries,
    chartEntries,
    today,
    weekStart,
    addEntry,
    remove,
  }
})
