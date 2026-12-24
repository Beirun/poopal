import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { useSessionStore } from '@/features/auth/session'
import { clock } from '@/lib/clock-instance'
import { openLocalDb } from '@/lib/local-db'
import {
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

/** The tracker Dashboard's state: which period, and the entries inside it. */
export const useTrackerStore = defineStore('tracker', () => {
  const session = useSessionStore()
  const key = ref<PeriodInput['key']>('today')
  const from = ref('')
  const to = ref('')
  const entries = ref<LocalEntry[]>([])
  const loading = ref(false)

  const weekStartsOn = localeFirstDay(
    typeof navigator === 'undefined' ? 'en-US' : navigator.language,
  )

  const input = computed<PeriodInput>(() =>
    key.value === 'custom' ? { key: 'custom', from: from.value, to: to.value } : { key: key.value },
  )
  const period = computed(() => resolvePeriod(input.value, clock().now(), { weekStartsOn }))
  const rangeError = computed(() => (period.value.ok ? '' : RANGE_MESSAGES[period.value.reason]))
  const label = computed(() =>
    key.value === 'custom'
      ? 'Specific range'
      : (PRESETS.find((p) => p.key === key.value)?.label ?? ''),
  )
  /** The card and the history come from the same list, so they cannot disagree. */
  const count = computed(() => entries.value.length)
  const owner = computed(() => session.user?.id ?? null)

  // The calendar and the chart read their own ranges, so they keep working when the period is Today.
  // They read the same entries as the history, so the three always agree (SC-010).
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
      // A range that is not valid leaves the card and the history as they were.
      if (current.ok) entries.value = await listEntries(db, { owner: owner.value, period: current })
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

  async function remove(id: string) {
    await deleteEntry(await openLocalDb(), id, owner.value)
    await refresh()
  }

  return {
    key,
    from,
    to,
    entries,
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
