<script setup lang="ts">
import { CalendarDate } from '@internationalized/date'
import { ChevronLeft, ChevronRight } from '@lucide/vue'
import { CalendarRoot } from 'reka-ui'
import type { DateValue } from 'reka-ui'
import { computed, shallowRef } from 'vue'
import {
  CalendarCell,
  CalendarCellTrigger,
  CalendarGrid,
  CalendarGridBody,
  CalendarGridHead,
  CalendarGridRow,
  CalendarHeadCell,
  CalendarHeader,
  CalendarHeading,
  CalendarNextButton,
  CalendarPrevButton,
} from '@/components/ui/calendar'
import { calendarMark, countByDay, monthRange } from './aggregates'

const props = defineProps<{
  /** Every entry for the months that may be on screen. The Dashboard period does not limit the calendar. */
  entries: readonly { loggedAt: Date }[]
  /** Today. A prop so tests can fix it. */
  now: Date
  weekStartsOn?: 0 | 1 | 2 | 3 | 4 | 5 | 6
}>()
const emit = defineEmits<{ month: [range: { start: Date; end: Date }] }>()

// A shallowRef keeps the date class as it is. A deep ref rewrites it into a type the calendar rejects.
const placeholder = shallowRef<DateValue>(
  new CalendarDate(props.now.getFullYear(), props.now.getMonth() + 1, 1),
)
const counts = computed(() => countByDay(props.entries))

const dayLabel = (day: DateValue) => {
  const count = counts.value.get(day.toString()) ?? 0
  const date = new Date(day.year, day.month - 1, day.day).toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  })
  return count === 0 ? date : `${date}, ${count} ${count === 1 ? 'poop' : 'poops'}`
}

function onPlaceholder(value: DateValue) {
  placeholder.value = new CalendarDate(value.year, value.month, 1)
  emit('month', monthRange(new Date(value.year, value.month - 1, 1)))
}
</script>

<template>
  <section aria-labelledby="calendar-title" class="flex flex-col gap-2">
    <h2 id="calendar-title" class="text-base font-semibold">Calendar</h2>
    <CalendarRoot
      v-slot="{ grid, weekDays }"
      :placeholder="placeholder"
      :week-starts-on="weekStartsOn ?? 1"
      :fixed-weeks="true"
      :prevent-deselect="true"
      class="rounded-xl border px-1 py-3"
      @update:placeholder="onPlaceholder"
    >
      <CalendarHeader class="relative flex items-center justify-between pb-2">
        <CalendarPrevButton data-testid="calendar-prev" aria-label="Previous month" class="size-11">
          <ChevronLeft class="size-4" aria-hidden="true" />
        </CalendarPrevButton>
        <CalendarHeading data-testid="calendar-heading" />
        <CalendarNextButton data-testid="calendar-next" aria-label="Next month" class="size-11">
          <ChevronRight class="size-4" aria-hidden="true" />
        </CalendarNextButton>
      </CalendarHeader>
      <CalendarGrid v-for="month in grid" :key="month.value.toString()" class="w-full">
        <CalendarGridHead>
          <CalendarGridRow>
            <CalendarHeadCell v-for="day in weekDays" :key="day">{{ day }}</CalendarHeadCell>
          </CalendarGridRow>
        </CalendarGridHead>
        <CalendarGridBody>
          <CalendarGridRow v-for="(week, index) in month.rows" :key="index" class="mt-1 w-full">
            <CalendarCell v-for="date in week" :key="date.toString()" :date="date">
              <CalendarCellTrigger
                :day="date"
                :month="month.value"
                :data-testid="`day-${date.toString()}`"
                :aria-label="dayLabel(date)"
                class="relative h-11 w-full"
              >
                <span aria-hidden="true">{{ date.day }}</span>
                <span
                  v-if="calendarMark(counts, date.toString()).icon"
                  data-testid="poop-icon"
                  class="absolute bottom-0 left-1/2 -translate-x-1/2 text-[0.7rem] leading-none grayscale"
                  aria-hidden="true"
                  >💩</span
                >
                <span
                  v-if="calendarMark(counts, date.toString()).badge !== null"
                  data-testid="day-badge"
                  class="absolute top-0 right-0 flex min-h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[0.65rem] leading-none font-medium text-primary-foreground"
                  aria-hidden="true"
                  >{{ calendarMark(counts, date.toString()).badge }}</span
                >
              </CalendarCellTrigger>
            </CalendarCell>
          </CalendarGridRow>
        </CalendarGridBody>
      </CalendarGrid>
    </CalendarRoot>
  </section>
</template>
