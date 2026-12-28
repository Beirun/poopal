<script setup lang="ts">
import { getLocalTimeZone, today } from '@internationalized/date'
import { ChevronLeft, ChevronRight } from '@lucide/vue'
import type { DateRange, DateValue } from 'reka-ui'
import { shallowRef } from 'vue'
import {
  RangeCalendarCell,
  RangeCalendarCellTrigger,
  RangeCalendarGrid,
  RangeCalendarGridBody,
  RangeCalendarGridHead,
  RangeCalendarGridRow,
  RangeCalendarHeadCell,
  RangeCalendarHeader,
  RangeCalendarHeading,
  RangeCalendarNextButton,
  RangeCalendarPrevButton,
} from '@/components/ui/range-calendar'
import { RangeCalendarRoot } from 'reka-ui'
import { PRESETS, type PeriodInput } from './period'

defineProps<{
  count: number
  label: string
  selected: PeriodInput['key']
  weekStartsOn?: 0 | 1 | 2 | 3 | 4 | 5 | 6
}>()
const emit = defineEmits<{
  select: [key: PeriodInput['key']]
  /** Calendar dates (`YYYY-MM-DD`), start first. Sent once both ends are picked. */
  range: [from: string, to: string]
}>()

const choices = [...PRESETS, { key: 'custom', label: 'Specific range' }] as const

// A shallowRef keeps the date classes as they are. A deep ref rewrites them into a type the calendar rejects.
const range = shallowRef<DateRange>({ start: undefined, end: undefined })
const placeholder = shallowRef<DateValue>(today(getLocalTimeZone()))

/** The range calendar orders the two taps itself, so the start is never after the end (FR-008). */
function onRange(value: DateRange) {
  range.value = value
  if (value.start && value.end) emit('range', value.start.toString(), value.end.toString())
}

const dayLabel = (day: DateValue) =>
  new Date(day.year, day.month - 1, day.day).toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  })
</script>

<template>
  <!-- The count for the chosen period, with the period buttons inside the card (FR-007, FR-008). -->
  <div
    data-testid="summary-card"
    class="flex flex-col gap-4 rounded-2xl border bg-card p-5 text-card-foreground"
  >
    <div>
      <p class="text-sm text-muted-foreground">{{ label }}</p>
      <p data-testid="count" class="text-6xl font-semibold tabular-nums">{{ count }}</p>
      <p class="text-sm text-muted-foreground">{{ count === 1 ? 'poop' : 'poops' }}</p>
    </div>
    <div class="flex flex-wrap gap-2" role="group" aria-label="Period">
      <button
        v-for="choice in choices"
        :key="choice.key"
        type="button"
        class="touch-target rounded-full border px-4 text-sm"
        :class="selected === choice.key ? 'bg-primary text-primary-foreground' : 'bg-background'"
        :aria-pressed="selected === choice.key"
        @click="emit('select', choice.key)"
      >
        {{ choice.label }}
      </button>
    </div>
    <!-- Specific range: one month, the first tap sets the start, the second the end (FR-008). -->
    <RangeCalendarRoot
      v-if="selected === 'custom'"
      v-slot="{ grid, weekDays }"
      data-slot="range-calendar"
      :model-value="range"
      :placeholder="placeholder"
      :week-starts-on="weekStartsOn ?? 1"
      :fixed-weeks="true"
      class="rounded-xl border px-1 py-3"
      @update:model-value="onRange"
      @update:placeholder="(value: DateValue) => (placeholder = value)"
    >
      <RangeCalendarHeader class="relative flex items-center justify-between pb-2">
        <RangeCalendarPrevButton aria-label="Previous month" class="static size-11 opacity-100">
          <ChevronLeft class="size-4" aria-hidden="true" />
        </RangeCalendarPrevButton>
        <RangeCalendarHeading />
        <RangeCalendarNextButton aria-label="Next month" class="static size-11 opacity-100">
          <ChevronRight class="size-4" aria-hidden="true" />
        </RangeCalendarNextButton>
      </RangeCalendarHeader>
      <RangeCalendarGrid v-for="month in grid" :key="month.value.toString()" class="w-full">
        <RangeCalendarGridHead>
          <RangeCalendarGridRow>
            <RangeCalendarHeadCell v-for="day in weekDays" :key="day" class="w-full">{{
              day
            }}</RangeCalendarHeadCell>
          </RangeCalendarGridRow>
        </RangeCalendarGridHead>
        <RangeCalendarGridBody>
          <RangeCalendarGridRow
            v-for="(week, index) in month.rows"
            :key="index"
            class="mt-1 w-full"
          >
            <RangeCalendarCell
              v-for="date in week"
              :key="date.toString()"
              :date="date"
              class="w-full"
            >
              <RangeCalendarCellTrigger
                :day="date"
                :month="month.value"
                :aria-label="dayLabel(date)"
                class="h-11 w-full"
                >{{ date.day }}</RangeCalendarCellTrigger
              >
            </RangeCalendarCell>
          </RangeCalendarGridRow>
        </RangeCalendarGridBody>
      </RangeCalendarGrid>
    </RangeCalendarRoot>
  </div>
</template>
