<script setup lang="ts">
import { CalendarDate } from '@internationalized/date'
import { ChevronDown, ChevronLeft, ChevronRight, Trash2, X } from '@lucide/vue'
import { format, subMonths, subWeeks } from 'date-fns'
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
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from '@/components/ui/drawer'
import type { LocalEntry } from '@/lib/local-db/entry-repo'
import { dayLabel, groupByDay, nearestDayOnOrBefore, placeLabel, type DayGroup } from './history'

const props = defineProps<{
  open: boolean
  /** Every entry, newest first. */
  entries: LocalEntry[]
  /** Today. A prop so tests can fix it. */
  now: Date
  weekStartsOn?: 0 | 1 | 2 | 3 | 4 | 5 | 6
}>()
const emit = defineEmits<{ 'update:open': [open: boolean]; delete: [id: string] }>()

const groups = computed(() => groupByDay(props.entries))
const scroller = ref<HTMLElement | null>(null)
/** The day whose entries are at the top of the list. Its label is pinned and is the jump to button (FR-009c). */
const current = ref<DayGroup | null>(null)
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
  let found: DayGroup | null = groups.value[0] ?? null
  for (const group of groups.value) {
    const label = el.querySelector<HTMLElement>(`[data-day="${group.key}"]`)
    if (!label) continue
    if (label.getBoundingClientRect().top - top <= 1) found = group
    else break
  }
  current.value = found
}

watch(groups, () => nextTick(updateCurrent), { immediate: true })
watch(
  () => props.open,
  (open) => {
    menuOpen.value = false
    if (open) nextTick(updateCurrent)
  },
)

/** Scrolls the list so the chosen day's label sits at the top, or the nearest earlier day with entries. */
function jumpTo(date: Date) {
  menuOpen.value = false
  const group = nearestDayOnOrBefore(groups.value, date)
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
  { label: 'First entry', date: () => groups.value.at(-1)?.day ?? props.now },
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
  <!-- Every entry, by day, newest first. The day at the top is pinned and opens the jump to menu (FR-009b to
       FR-009d), modeled on a chat list's date pills. -->
  <Drawer :open="open" @update:open="emit('update:open', $event)">
    <DrawerContent
      data-testid="full-history"
      class="data-[swipe-direction=down]:mt-0 data-[swipe-direction=down]:h-dvh data-[swipe-direction=down]:max-h-dvh"
    >
      <div class="flex items-center gap-3 px-4 pt-safe pb-2">
        <div class="min-w-0 flex-1 pt-3">
          <DrawerTitle class="text-base font-semibold">All entries</DrawerTitle>
          <DrawerDescription class="sr-only">Every entry, newest first, by day.</DrawerDescription>
        </div>
        <button
          type="button"
          aria-label="Close"
          class="touch-target mt-3 flex items-center justify-center rounded-full"
          @click="emit('update:open', false)"
        >
          <X class="size-5" aria-hidden="true" />
        </button>
      </div>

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
                    <CalendarHeadCell v-for="day in weekDays" :key="day">{{
                      day
                    }}</CalendarHeadCell>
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
          data-testid="full-history-scroll"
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
              <li
                v-for="entry in group.entries"
                :key="entry.id"
                data-testid="full-history-row"
                class="flex items-center gap-3 p-3"
              >
                <div class="min-w-0 flex-1">
                  <p class="truncate text-sm font-medium">{{ placeLabel(entry) }}</p>
                  <p class="text-xs text-muted-foreground">
                    {{ format(entry.loggedAt, 'h:mm a') }}
                  </p>
                </div>
                <button
                  type="button"
                  class="touch-target flex items-center justify-center rounded-full text-muted-foreground"
                  aria-label="Delete entry"
                  @click="emit('delete', entry.id)"
                >
                  <Trash2 class="size-4" aria-hidden="true" />
                </button>
              </li>
            </ul>
          </section>
          <!-- Room after the last day, so even the oldest day can scroll up to the top and be pinned. -->
          <div aria-hidden="true" class="h-[calc(100%-4rem)]" />
        </div>
      </div>
    </DrawerContent>
  </Drawer>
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
