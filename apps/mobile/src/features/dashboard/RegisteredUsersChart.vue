<script setup lang="ts">
import UsageChartCard from './UsageChartCard.vue'
import type { Granularity, SeriesPoint } from './use-admin-analytics'

defineProps<{ points: readonly SeriesPoint[] | null; view: Granularity }>()
const emit = defineEmits<{ view: [view: Granularity] }>()
</script>

<template>
  <!-- A line: the total number of accounts over time. It only ever goes up, unless an account is deleted. -->
  <UsageChartCard
    id="registered"
    title="Registered users"
    kind="line"
    y-label="Registered users"
    empty-text="No users yet."
    :points="points"
    :view="view"
    @view="emit('view', $event)"
  />
</template>
