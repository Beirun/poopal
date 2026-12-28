<script setup lang="ts">
import { getLocalTimeZone, parseDate, today } from '@internationalized/date'
import { ChevronLeft, ChevronRight } from '@lucide/vue'
import type { DateRange, DateValue } from 'reka-ui'
import { RangeCalendarRoot } from 'reka-ui'
import { motion } from 'motion-v'
import { ref, shallowRef, useId } from 'vue'
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover'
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
import { DURATION, TRANSITION } from '@/lib/motion'
import type { PeriodInput } from './period'

const props = defineProps<{
  count: number
  /** The period's full name, or a range's dates (FR-007). */
  label: string
  selected: PeriodInput['key']
  /** The chosen range, as calendar dates (`YYYY-MM-DD`), so reopening the calendar shows it (FR-008a). */
  from: string
  to: string
  weekStartsOn?: 0 | 1 | 2 | 3 | 4 | 5 | 6
}>()
const emit = defineEmits<{
  select: [key: PeriodInput['key']]
  /** Calendar dates (`YYYY-MM-DD`), start first. Sent once both ends are picked. */
  range: [from: string, to: string]
}>()

/** Short labels, so all five fit one row on a 360 px phone (FR-008). */
const segments = [
  { key: 'today', label: 'Today' },
  { key: 'week', label: 'Week' },
  { key: 'month', label: 'Month' },
  { key: 'year', label: 'Year' },
  { key: 'custom', label: 'Range' },
] as const

/** Unique per card, so the highlight never slides into another card's bar. */
const highlightId = `period-highlight-${useId()}`

const calendarOpen = ref(false)
// A shallowRef keeps the date classes as they are. A deep ref rewrites them into a type the calendar rejects.
const range = shallowRef<DateRange>({ start: undefined, end: undefined })
const placeholder = shallowRef<DateValue>(today(getLocalTimeZone()))

function choose(key: PeriodInput['key']) {
  if (key !== 'custom') {
    calendarOpen.value = false
    emit('select', key)
    return
  }
  // Range opens the floating calendar, showing the range already chosen (FR-008a).
  const start = props.from ? parseDate(props.from) : undefined
  const end = props.to ? parseDate(props.to) : undefined
  range.value = { start, end }
  placeholder.value = start ?? today(getLocalTimeZone())
  calendarOpen.value = true
}

/** The calendar orders the two taps itself, so the start is never after the end. Both picked: apply and close. */
function onRange(value: DateRange) {
  range.value = value
  if (value.start && value.end) {
    emit('select', 'custom')
    emit('range', value.start.toString(), value.end.toString())
    calendarOpen.value = false
  }
}

const dayLabel = (day: DateValue) =>
  new Date(day.year, day.month - 1, day.day).toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  })
</script>

<template>
  <!-- The period bar along the card's top edge, touching its sides, then the count for that period (FR-007,
       FR-008). The card clips the bar to its rounded corners. -->
  <div
    data-testid="summary-card"
    class="flex flex-col overflow-hidden rounded-2xl border bg-card text-card-foreground"
  >
    <Popover v-model:open="calendarOpen">
      <PopoverAnchor as-child>
        <!-- One row of joined segments, like a button group (FR-008). -->
        <div role="group" aria-label="Period" class="flex w-full border-b bg-muted p-1.5">
          <button
            v-for="segment in segments"
            :key="segment.key"
            type="button"
            class="touch-target relative flex-1 rounded-lg px-1 text-sm font-medium transition-colors"
            :class="selected === segment.key ? 'text-primary-foreground' : 'text-muted-foreground'"
            :aria-pressed="selected === segment.key"
            :aria-haspopup="segment.key === 'custom' ? 'dialog' : undefined"
            :aria-expanded="segment.key === 'custom' ? calendarOpen : undefined"
            @click="choose(segment.key)"
          >
            <!-- One highlight that slides from segment to segment, like the tab bar's (FR-008). -->
            <motion.span
              v-if="selected === segment.key"
              data-testid="period-highlight"
              aria-hidden="true"
              :layout-id="highlightId"
              class="absolute inset-0 rounded-lg bg-primary"
              :transition="TRANSITION(DURATION.base)"
            />
            <span class="relative">{{ segment.label }}</span>
          </button>
        </div>
      </PopoverAnchor>
      <!-- Floats below the bar over the content under it, and grows in and out from the bar (FR-008a,
           FR-008b). Tapping outside or Escape closes it and keeps the previous range. -->
      <PopoverContent
        data-testid="range-popover"
        side="bottom"
        align="center"
        :side-offset="6"
        class="w-[min(22rem,calc(100vw-2rem))] p-1 duration-200"
      >
        <RangeCalendarRoot
          v-slot="{ grid, weekDays }"
          data-slot="range-calendar"
          :model-value="range"
          :placeholder="placeholder"
          :week-starts-on="weekStartsOn ?? 1"
          :fixed-weeks="true"
          class="px-1 py-2"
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
      </PopoverContent>
    </Popover>
    <div class="px-5 pt-4 pb-5">
      <p class="text-sm text-muted-foreground">{{ label }}</p>
      <p data-testid="count" class="text-6xl font-semibold tabular-nums">{{ count }}</p>
      <p class="text-sm text-muted-foreground">{{ count === 1 ? 'poop' : 'poops' }}</p>
    </div>
  </div>
</template>
