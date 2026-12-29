<script setup lang="ts">
import { Trash2 } from '@lucide/vue'
import { format } from 'date-fns'
import type { LocalEntry } from '@/lib/local-db/entry-repo'
import EmptyMascot from '@/components/EmptyMascot.vue'
import { placeLabel } from './history'

defineProps<{
  /** The latest entries, newest first. The period does not filter them (FR-009). */
  entries: LocalEntry[]
  /** There are more entries than shown, so the list ends with View More (FR-009b). */
  hasMore: boolean
}>()
const emit = defineEmits<{ delete: [id: string]; more: [] }>()
</script>

<template>
  <section data-testid="history" aria-labelledby="history-title" class="flex flex-col gap-2">
    <h2 id="history-title" class="text-base font-semibold">History</h2>
    <!-- Always as tall as 5 rows (FR-009a). Fewer rows sit at the top with blank space below, the empty
         message sits in the middle, and more than 5 scroll inside the list, not the page. Each row is 3.75rem. -->
    <div
      v-if="entries.length === 0"
      data-testid="history-list"
      class="flex h-[18.75rem] flex-col items-center justify-center gap-3 rounded-xl border border-dashed p-4"
    >
      <EmptyMascot class="h-28 w-auto text-muted-foreground" />
      <p class="text-center text-sm text-muted-foreground">
        No entries yet. Tap Log new entry to add one.
      </p>
    </div>
    <ul
      v-else
      data-testid="history-list"
      class="flex h-[18.75rem] flex-col divide-y overflow-y-auto overscroll-contain rounded-xl border"
    >
      <li
        v-for="entry in entries"
        :key="entry.id"
        data-testid="history-row"
        class="flex h-15 shrink-0 items-center gap-3 px-3"
      >
        <div class="min-w-0 flex-1">
          <p class="truncate text-sm font-medium">{{ placeLabel(entry) }}</p>
          <p class="text-xs text-muted-foreground">
            {{ format(entry.loggedAt, 'EEE, MMM d, h:mm a') }}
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
      <li v-if="hasMore" class="flex h-15 shrink-0 items-center justify-center px-3">
        <button
          type="button"
          class="touch-target w-full rounded-full text-sm font-medium"
          @click="emit('more')"
        >
          View More
        </button>
      </li>
    </ul>
  </section>
</template>
