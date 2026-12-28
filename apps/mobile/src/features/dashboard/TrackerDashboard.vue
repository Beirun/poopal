<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useSessionStore } from '@/features/auth/session'
import { Button } from '@/components/ui/button'
import LogEntryDrawer from '@/features/logging/LogEntryDrawer.vue'
import UnpinnedDialog from '@/features/logging/UnpinnedDialog.vue'
import { followUpAfterUnpinned } from '@/features/logging/follow-up'
import type { Place } from '@/lib/local-db/entry-repo'
import { syncNow } from '@/lib/sync/runtime'
import { useAddFlowRequest } from '@/stores/add-flow-request'
import CalendarCard from './CalendarCard.vue'
import ChartCard from './ChartCard.vue'
import HistoryList from './HistoryList.vue'
import FullHistoryDrawer from './FullHistoryDrawer.vue'
import SummaryCard from './SummaryCard.vue'
import { useTrackerStore } from './tracker-store'

const tracker = useTrackerStore()
const session = useSessionStore()
const router = useRouter()
const addFlowRequest = useAddFlowRequest()

const drawerOpen = ref(false)
const questionOpen = ref(false)

async function save(place: Place) {
  await tracker.addEntry(place)
  drawerOpen.value = false
  syncNow()
  // An Unpinned Location entry is followed by the offer to add that place to the map (FR-021).
  if (place.kind === 'unpinned') questionOpen.value = true
}

async function addToMap() {
  questionOpen.value = false
  await followUpAfterUnpinned(router, session, addFlowRequest)
}

onMounted(() => tracker.refresh())
// Signing in or out switches whose entries are shown.
watch(
  () => tracker.owner,
  () => tracker.refresh(),
)
</script>

<template>
  <section class="pb-tabbar flex flex-col gap-4 px-4 pt-safe">
    <h1 class="pt-4 text-lg font-semibold">Dashboard</h1>
    <!-- The card first, with its period buttons inside; Log new entry right below; then the latest entries
         (FR-005, FR-007 to FR-009). -->
    <SummaryCard
      :count="tracker.count"
      :label="tracker.label"
      :selected="tracker.key"
      :from="tracker.from"
      :to="tracker.to"
      :week-starts-on="tracker.weekStart"
      @select="tracker.choose"
      @range="tracker.setRange"
    />
    <Button data-testid="log-new-entry" class="touch-target w-full" @click="drawerOpen = true"
      >Log new entry</Button
    >
    <HistoryList
      :entries="tracker.entries"
      :has-more="tracker.hasMore"
      @delete="tracker.remove"
      @more="tracker.setFullHistory(true)"
    />
    <CalendarCard
      :entries="tracker.calendarEntries"
      :now="tracker.today"
      :week-starts-on="tracker.weekStart"
      @month="tracker.showMonth"
    />
    <ChartCard
      :entries="tracker.chartEntries"
      :now="tracker.today"
      :week-starts-on="tracker.weekStart"
      @view="tracker.showChartView"
    />
    <FullHistoryDrawer
      :open="tracker.fullHistoryOpen"
      :entries="tracker.allEntries"
      :now="tracker.today"
      :week-starts-on="tracker.weekStart"
      @update:open="tracker.setFullHistory"
      @delete="tracker.remove"
    />
    <LogEntryDrawer v-model:open="drawerOpen" @save="save" />
    <UnpinnedDialog v-model:open="questionOpen" @add="addToMap" @dismiss="questionOpen = false" />
  </section>
</template>
