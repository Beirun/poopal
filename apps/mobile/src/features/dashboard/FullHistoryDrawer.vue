<script setup lang="ts">
import { Trash2 } from '@lucide/vue'
import { format } from 'date-fns'
import { computed } from 'vue'
import DayList from '@/components/DayList.vue'
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from '@/components/ui/drawer'
import { groupByDay } from '@/lib/day-groups'
import type { LocalEntry } from '@/lib/local-db/entry-repo'
import { placeLabel } from './history'

const props = defineProps<{
  open: boolean
  /** Every entry, newest first. */
  entries: LocalEntry[]
  /** Today. A prop so tests can fix it. */
  now: Date
  weekStartsOn?: 0 | 1 | 2 | 3 | 4 | 5 | 6
}>()
const emit = defineEmits<{ 'update:open': [open: boolean]; delete: [id: string] }>()

const groups = computed(() => groupByDay(props.entries, (entry) => entry.loggedAt))
</script>

<template>
  <!-- Every entry, by day, newest first. The day at the top is pinned and opens the jump to menu (FR-009b to
       FR-009d), modeled on a chat list's date pills. -->
  <Drawer :open="open" @update:open="emit('update:open', $event)">
    <DrawerContent
      data-testid="full-history"
      class="data-[swipe-direction=down]:mt-0 data-[swipe-direction=down]:h-dvh data-[swipe-direction=down]:max-h-dvh"
    >
      <!-- No X button (FR-004c): the drawer closes with a swipe down, the back button, or Escape. -->
      <div class="px-4 pt-safe pb-2">
        <div class="min-h-11 pt-3">
          <DrawerTitle class="text-base font-semibold">All entries</DrawerTitle>
          <DrawerDescription class="sr-only">Every entry, newest first, by day.</DrawerDescription>
        </div>
      </div>

      <DayList
        :groups="groups"
        :now="now"
        :week-starts-on="weekStartsOn"
        :active="open"
        first-label="First entry"
        scroll-test-id="full-history-scroll"
      >
        <template #item="{ item }">
          <li data-testid="full-history-row" class="flex items-center gap-3 p-3">
            <div class="min-w-0 flex-1">
              <p class="truncate text-sm font-medium">{{ placeLabel(item) }}</p>
              <p class="text-xs text-muted-foreground">
                {{ format(item.loggedAt, 'h:mm a') }}
              </p>
            </div>
            <button
              type="button"
              class="touch-target flex items-center justify-center rounded-full text-muted-foreground"
              aria-label="Delete entry"
              @click="emit('delete', item.id)"
            >
              <Trash2 class="size-4" aria-hidden="true" />
            </button>
          </li>
        </template>
      </DayList>
    </DrawerContent>
  </Drawer>
</template>
