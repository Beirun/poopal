<script setup lang="ts">
import { CurveType } from '@unovis/ts'
import { VisAxis, VisLine, VisStackedBar, VisXYContainer } from '@unovis/vue'
import { format } from 'date-fns'
import { computed } from 'vue'
import {
  ChartContainer,
  ChartCrosshair,
  ChartTooltip,
  type ChartConfig,
} from '@/components/ui/chart'
import { DURATION, motionDuration } from '@/lib/motion'
import {
  GRANULARITIES,
  GRANULARITY_LABELS,
  type Granularity,
  type SeriesPoint,
} from './use-admin-analytics'

const props = defineProps<{
  /** Prefix for the test ids: `registered` or `active`. */
  id: string
  title: string
  kind: 'line' | 'bar'
  /** What one point is, for the axis and the tooltip. */
  yLabel: string
  emptyText: string
  points: readonly SeriesPoint[] | null
  view: Granularity
}>()
const emit = defineEmits<{ view: [view: Granularity] }>()

const data = computed(() => props.points ?? [])
/** Every figure is zero: there is nothing to draw yet, which is not an error. */
const empty = computed(() => props.points !== null && data.value.every((p) => p.value === 0))

const animationMs = motionDuration(DURATION.slow) * 1000
const config: ChartConfig = { value: { label: props.yLabel, color: 'var(--foreground)' } }

const maxValue = computed(() => Math.max(1, ...data.value.map((p) => p.value)))
const yTicks = computed(() => (maxValue.value <= 4 ? maxValue.value + 1 : undefined))

/** "2026-11-05", "2026-11", or "2026" as a local date for formatting. */
function dateOf(period: string): Date {
  const [year, month, day] = period.split('-').map(Number)
  return new Date(year!, (month ?? 1) - 1, day ?? 1)
}
const labelOf = (period: string, short: boolean) => {
  const date = dateOf(period)
  if (props.view === 'year') return format(date, 'yyyy')
  if (props.view === 'month') return format(date, short ? 'MMM' : 'MMM yyyy')
  return format(date, short ? 'MMM d' : 'EEE, MMM d, yyyy')
}

const tickFormat = (index: number) => {
  const point = data.value[Math.round(index)]
  return point ? labelOf(point.period, true) : ''
}
// About six labels, whatever the number of points.
const xTickValues = computed(() => {
  const step = Math.max(1, Math.ceil(data.value.length / 6))
  return data.value.map((_, index) => index).filter((index) => index % step === 0)
})
const tooltip = (point: SeriesPoint) =>
  `${labelOf(point.period, false)}: ${point.value.toLocaleString('en-US')}`

const latest = computed(() => data.value.at(-1)?.value ?? 0)
const summary = computed(
  () =>
    `${props.kind === 'line' ? 'Line' : 'Bar'} chart of ${props.yLabel.toLowerCase()} ${GRANULARITY_LABELS[props.view].toLowerCase()}. Latest: ${latest.value.toLocaleString('en-US')}.`,
)
const xLabel = computed(() => (props.kind === 'line' ? 'Date' : 'Period'))
</script>

<template>
  <section :data-testid="`${id}-card`" class="flex flex-col gap-3">
    <h2 class="text-base font-semibold">{{ title }}</h2>

    <div
      :data-testid="`${id}-views`"
      class="flex gap-2"
      role="group"
      :aria-label="`${title} range`"
    >
      <button
        v-for="option in GRANULARITIES"
        :key="option"
        type="button"
        class="touch-target rounded-full border px-4 text-sm"
        :class="view === option ? 'bg-primary text-primary-foreground' : 'bg-background'"
        :aria-pressed="view === option"
        @click="emit('view', option)"
      >
        {{ GRANULARITY_LABELS[option] }}
      </button>
    </div>

    <div class="rounded-xl border p-3">
      <p
        v-if="empty"
        :data-testid="`${id}-empty`"
        role="status"
        class="py-12 text-center text-sm text-muted-foreground"
      >
        {{ emptyText }}
      </p>
      <p
        v-else-if="points === null"
        :data-testid="`${id}-loading`"
        class="py-12 text-center text-sm text-muted-foreground"
        aria-busy="true"
      >
        Loading...
      </p>
      <template v-else>
        <ChartContainer
          :data-testid="`${id}-chart`"
          :data-kind="kind"
          :data-series="JSON.stringify(data)"
          role="img"
          :aria-label="summary"
          :config="config"
          class="aspect-[4/3] w-full"
        >
          <VisXYContainer
            :data="data"
            :y-domain="[0, maxValue]"
            :padding="{ top: 8, right: 8, bottom: 4, left: 4 }"
          >
            <VisLine
              v-if="kind === 'line'"
              :duration="animationMs"
              :x="(_: SeriesPoint, index: number) => index"
              :y="(point: SeriesPoint) => point.value"
              :curve-type="CurveType.Linear"
              color="var(--foreground)"
            />
            <VisStackedBar
              v-else
              :duration="animationMs"
              :x="(_: SeriesPoint, index: number) => index"
              :y="[(point: SeriesPoint) => point.value]"
              :bar-padding="0.2"
              :rounded-corners="2"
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
              :template="(point: SeriesPoint) => tooltip(point)"
              color="var(--foreground)"
            />
            <ChartTooltip />
          </VisXYContainer>
        </ChartContainer>
        <div class="flex items-center justify-between pt-1 text-xs text-muted-foreground">
          <span :data-testid="`${id}-y-label`">{{ yLabel }}</span>
          <span :data-testid="`${id}-x-label`">{{ xLabel }}</span>
        </div>
      </template>
    </div>
  </section>
</template>
