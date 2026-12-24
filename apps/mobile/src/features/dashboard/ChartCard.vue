<script setup lang="ts">
import { CurveType } from '@unovis/ts'
import { VisAxis, VisLine, VisXYContainer } from '@unovis/vue'
import { format } from 'date-fns'
import { computed, ref } from 'vue'
import { DURATION, motionDuration } from '@/lib/motion'
import {
  ChartContainer,
  ChartCrosshair,
  ChartTooltip,
  type ChartConfig,
} from '@/components/ui/chart'
import {
  CHART_VIEW_LABELS,
  CHART_VIEWS,
  chartSeries,
  type ChartPoint,
  type ChartView,
} from './aggregates'

const props = defineProps<{
  /** Entries for the whole chart range. The Dashboard period does not limit the chart. */
  entries: readonly { loggedAt: Date }[]
  now: Date
  weekStartsOn?: 0 | 1 | 2 | 3 | 4 | 5 | 6
}>()
const emit = defineEmits<{ view: [view: ChartView] }>()

const view = ref<ChartView>('week')
const series = computed(() =>
  chartSeries(props.entries, view.value, props.now, { weekStartsOn: props.weekStartsOn ?? 1 }),
)
const points = computed(() => series.value.points)

/** The chart animates when its data changes, unless the user asked for reduced motion (FR-004). */
const animationMs = motionDuration(DURATION.slow) * 1000

const config: ChartConfig = { count: { label: 'Poops', color: 'var(--foreground)' } }

// Whole numbers only on the vertical axis, since a count is never a fraction.
const maxCount = computed(() => Math.max(1, ...points.value.map((point) => point.count)))
const yTicks = computed(() => (maxCount.value <= 4 ? maxCount.value + 1 : undefined))

const tickFormat = (index: number) => {
  const point = points.value[Math.round(index)]
  if (!point) return ''
  return view.value === 'year'
    ? format(point.date, 'MMM')
    : view.value === 'month'
      ? format(point.date, 'd')
      : format(point.date, 'EEE')
}
// A year has 365 points, so label only the first day of each month. A month labels about every 5th day.
const xTickValues = computed(() => {
  const all = points.value.map((_, index) => index)
  if (view.value === 'year') return all.filter((index) => points.value[index]?.date.getDate() === 1)
  if (view.value === 'month') return all.filter((index) => index % 5 === 0)
  return all
})

const summary = computed(() => {
  const total = series.value.total
  const noun = total === 1 ? 'poop' : 'poops'
  const range = `${format(series.value.start, 'MMM d, yyyy')} to ${format(new Date(series.value.end.getTime() - 1), 'MMM d, yyyy')}`
  return `${total} ${noun} from ${range}.`
})

const tooltip = (point: ChartPoint) =>
  `${format(point.date, 'EEE, MMM d')}: ${point.count} ${point.count === 1 ? 'poop' : 'poops'}`

function choose(next: ChartView) {
  view.value = next
  emit('view', next)
}
</script>

<template>
  <section aria-labelledby="chart-title" class="flex flex-col gap-3">
    <h2 id="chart-title" class="text-base font-semibold">Poops per day</h2>

    <div data-testid="chart-views" class="flex gap-2" role="group" aria-label="Chart range">
      <button
        v-for="option in CHART_VIEWS"
        :key="option"
        type="button"
        class="touch-target rounded-full border px-4 text-sm"
        :class="view === option ? 'bg-primary text-primary-foreground' : 'bg-background'"
        :aria-pressed="view === option"
        @click="choose(option)"
      >
        {{ CHART_VIEW_LABELS[option] }}
      </button>
    </div>

    <div class="rounded-xl border p-3">
      <ChartContainer
        data-testid="chart"
        role="img"
        :aria-label="`Line chart of poops per day. ${summary}`"
        :data-series="
          JSON.stringify(points.map((point) => ({ day: point.day, count: point.count })))
        "
        :config="config"
        class="aspect-[4/3] w-full"
      >
        <VisXYContainer
          :data="points"
          :y-domain="[0, maxCount]"
          :padding="{ top: 8, right: 8, bottom: 4, left: 4 }"
        >
          <VisLine
            :duration="animationMs"
            :x="(_: ChartPoint, index: number) => index"
            :y="(point: ChartPoint) => point.count"
            :curve-type="CurveType.Linear"
            color="var(--foreground)"
          />
          <VisAxis
            :duration="animationMs"
            type="x"
            :tick-format="tickFormat"
            :tick-values="xTickValues"
            :grid-line="false"
            :domain-line="false"
          />
          <VisAxis
            :duration="animationMs"
            type="y"
            :num-ticks="yTicks"
            :tick-format="(value: number) => (Number.isInteger(value) ? String(value) : '')"
            :domain-line="false"
          />
          <ChartCrosshair
            :template="(point: ChartPoint) => tooltip(point)"
            color="var(--foreground)"
          />
          <ChartTooltip />
        </VisXYContainer>
      </ChartContainer>
      <div class="flex items-center justify-between pt-1 text-xs text-muted-foreground">
        <span data-testid="y-axis-label">Poops</span>
        <span data-testid="x-axis-label">Day</span>
      </div>
    </div>

    <p data-testid="chart-summary" class="text-sm text-muted-foreground">{{ summary }}</p>
  </section>
</template>
