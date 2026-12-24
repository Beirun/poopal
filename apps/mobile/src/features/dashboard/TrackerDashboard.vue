<script setup lang="ts">
import { onMounted, watch } from 'vue'
import HistoryList from './HistoryList.vue'
import PeriodSelector from './PeriodSelector.vue'
import SummaryCard from './SummaryCard.vue'
import { useTrackerStore } from './tracker-store'

const tracker = useTrackerStore()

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
    <SummaryCard :count="tracker.count" :label="tracker.label" />
    <PeriodSelector
      :selected="tracker.key"
      :from="tracker.from"
      :to="tracker.to"
      :error="tracker.rangeError"
      @select="tracker.choose"
      @range="tracker.setRange"
    />
    <HistoryList :entries="tracker.entries" @delete="tracker.remove" />
  </section>
</template>
