<script setup lang="ts" generic="T extends { id: string }">
// A list split into days, newest first, like a chat's date pills. The day at the top stays pinned, and tapping
// it opens a jump to menu with shortcuts and a month calendar (FR-009c, FR-009d, FR-008b). The full history
// drawer and Suggestion History both use it (FR-052f).
import { CalendarDate } from '@internationalized/date'
import { ChevronDown, ChevronLeft, ChevronRight } from '@lucide/vue'
import { subMonths, subWeeks } from 'date-fns'
import { CalendarRoot } from 'reka-ui'
import type { DateValue } from 'reka-ui'
import { computed, nextTick, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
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
import { dayLabel, nearestDayOnOrBefore, type DayGroup } from '@/lib/day-groups'

const props = withDefaults(
  defineProps<{
    /** The items split into days, newest day first. */
    groups: DayGroup<T>[]
    /** Today. A prop so tests can fix it. */
    now: Date
    /** The last shortcut, which jumps to the oldest day: "First entry" or "First suggestion". */
    firstLabel: string
    weekStartsOn?: 0 | 1 | 2 | 3 | 4 | 5 | 6
    /** The scrolling list's test id. */
    scrollTestId?: string
    /** Shown on screen now. Going from hidden to shown closes the menu and finds the day at the top again. */
    active?: boolean
  }>(),
  { weekStartsOn: 1, scrollTestId: 'day-list-scroll', active: true },
)
defineSlots<{ item(props: { item: T }): unknown }>()

const scroller = ref<HTMLElement | null>(null)
/** The day whose entries are at the top of the list. Its label is pinned and is the jump to button (FR-009c). */
const current = ref<DayGroup<T> | null>(null)
const menuOpen = ref(false)

const todayDate = computed(
  () => new CalendarDate(props.now.getFullYear(), props.now.getMonth() + 1, props.now.getDate()),
)
// A shallowRef keeps the date class as it is. A deep ref rewrites it into a type the calendar rejects.
const placeholder = shallowRef<DateValue>(todayDate.value)
const isLater = (date: DateValue) => date.compare(todayDate.value) > 0

/** Finds the day at the top of the list, from the day labels that have scrolled past it. */
function updateCurrent() {
  const el = scroller.value
  if (!el) return
  const top = el.getBoundingClientRect().top
  let found: DayGroup<T> | null = props.groups[0] ?? null
  for (const group of props.groups) {
    const label = el.querySelector<HTMLElement>(`[data-day="${group.key}"]`)
    if (!label) continue
    if (label.getBoundingClientRect().top - top <= 1) found = group
    else break
  }
  current.value = found
}

watch(
  () => props.groups,
  () => nextTick(updateCurrent),
  { immediate: true },
)
watch(
  () => props.active,
  (active) => {
    menuOpen.value = false
    if (active) nextTick(updateCurrent)
  },
)

/** Scrolls the list so the chosen day's label sits at the top, or the nearest earlier day with entries. */
function jumpTo(date: Date) {
  menuOpen.value = false
  const group = nearestDayOnOrBefore(props.groups, date)
  const el = scroller.value
  if (!group || !el) return
  const label = el.querySelector<HTMLElement>(`[data-day="${group.key}"]`)
  if (!label) return
  el.scrollTop += label.getBoundingClientRect().top - el.getBoundingClientRect().top
  current.value = group
}

const shortcuts = computed(() => [
  { label: 'Last week', date: () => subWeeks(props.now, 1) },
  { label: 'Last month', date: () => subMonths(props.now, 1) },
  { label: props.firstLabel, date: () => props.groups.at(-1)?.day ?? props.now },
])

function pickDay(value: DateValue | undefined) {
  if (!value) return
  jumpTo(new Date(value.year, value.month - 1, value.day))
}

function toggleMenu() {
  menuOpen.value = !menuOpen.value
  if (menuOpen.value && current.value)
    placeholder.value = new CalendarDate(
      current.value.day.getFullYear(),
      current.value.day.getMonth() + 1,
      1,
    )
}

// Tapping anywhere outside the menu closes it.
function onOutside(event: Event) {
  if (!menuOpen.value) return
  const target = event.target
  if (
    target instanceof Element &&
    target.closest('[data-testid="jump-menu"], [data-testid="jump-to"]')
  )
    return
  menuOpen.value = false
}
watch(menuOpen, (open) =>
  open
    ? document.addEventListener('pointerdown', onOutside, true)
    : document.removeEventListener('pointerdown', onOutside, true),
)
onBeforeUnmount(() => document.removeEventListener('pointerdown', onOutside, true))

const dayAria = (day: DateValue) =>
  new Date(day.year, day.month - 1, day.day).toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  })
</script>

<template>
  <div class="relative min-h-0 flex-1">
    <!-- The pinned label of the day at the top. Tapping it opens the jump to menu (FR-009c, FR-009d). -->
    <div
      v-if="current"
      class="pointer-events-none absolute inset-x-0 top-2 z-10 flex justify-center"
    >
      <button
        data-testid="jump-to"
        type="button"
        class="pointer-events-auto touch-target flex items-center gap-1 rounded-full border bg-background px-4 text-xs font-medium shadow-sm"
        :aria-expanded="menuOpen"
        aria-haspopup="dialog"
        @click="toggleMenu"
      >
        {{ dayLabel(current.day, now) }}
        <ChevronDown class="size-3.5" aria-hidden="true" />
      </button>
    </div>

    <!-- Fades and grows in from the pinned label, and shrinks back out when closed (FR-008b). -->
    <Transition name="jump-menu">
      <div
        v-if="menuOpen"
        data-testid="jump-menu"
        role="dialog"
        aria-label="Jump to"
        class="absolute inset-x-4 top-14 z-20 rounded-2xl border bg-popover p-3 text-popover-foreground shadow-lg"
      >
        <p class="border-b pb-1 text-xs text-muted-foreground">Jump to</p>
        <div class="flex flex-col py-1">
          <button
            v-for="shortcut in shortcuts"
            :key="shortcut.label"
            type="button"
            class="touch-target rounded-lg px-2 text-left text-sm"
            @click="jumpTo(shortcut.date())"
          >
            {{ shortcut.label }}
          </button>
        </div>
        <p class="border-b pb-1 text-xs text-muted-foreground">Jump to a date</p>
        <CalendarRoot
          v-slot="{ grid, weekDays }"
          :placeholder="placeholder"
          :week-starts-on="weekStartsOn ?? 1"
          :fixed-weeks="true"
          :is-date-disabled="isLater"
          class="pt-2"
          @update:placeholder="(value: DateValue) => (placeholder = value)"
          @update:model-value="pickDay"
        >
          <CalendarHeader class="relative flex items-center justify-between pb-1">
            <CalendarPrevButton aria-label="Previous month" class="size-11">
              <ChevronLeft class="size-4" aria-hidden="true" />
            </CalendarPrevButton>
            <CalendarHeading />
            <CalendarNextButton aria-label="Next month" class="size-11">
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
              <CalendarGridRow v-for="(week, index) in month.rows" :key="index" class="w-full">
                <CalendarCell v-for="date in week" :key="date.toString()" :date="date">
                  <CalendarCellTrigger
                    :day="date"
                    :month="month.value"
                    :aria-label="dayAria(date)"
                    class="h-11 w-full"
                    >{{ date.day }}</CalendarCellTrigger
                  >
                </CalendarCell>
              </CalendarGridRow>
            </CalendarGridBody>
          </CalendarGrid>
        </CalendarRoot>
      </div>
    </Transition>

    <div
      ref="scroller"
      :data-testid="scrollTestId"
      class="h-full overflow-y-auto overscroll-contain px-4 pb-safe"
      @scroll.passive="updateCurrent"
    >
      <section v-for="group in groups" :key="group.key" class="pb-2">
        <div :data-day="group.key" class="flex justify-center pt-2 pb-1">
          <span
            data-testid="day-label"
            class="rounded-full border px-3 py-1 text-xs text-muted-foreground"
          >
            {{ dayLabel(group.day, now) }}
          </span>
        </div>
        <ul class="flex flex-col divide-y rounded-xl border">
          <template v-for="item in group.items" :key="item.id">
            <slot name="item" :item="item" />
          </template>
        </ul>
      </section>
      <!-- Room after the last day, so even the oldest day can scroll up to the top and be pinned. -->
      <div aria-hidden="true" class="h-[calc(100%-4rem)]" />
    </div>
  </div>
</template>

<style scoped>
.jump-menu-enter-active {
  animation: jump-menu-in 200ms ease-out;
}
.jump-menu-leave-active {
  animation: jump-menu-in 150ms ease-in reverse;
}
@keyframes jump-menu-in {
  from {
    opacity: 0;
    transform: translateY(-0.5rem) scale(0.95);
  }
  to {
    opacity: 1;
    transform: none;
  }
}
.jump-menu-enter-active,
.jump-menu-leave-active {
  transform-origin: top center;
}
</style>
