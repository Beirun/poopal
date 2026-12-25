<script setup lang="ts">
import UsageChartCard from './UsageChartCard.vue'
import type { Granularity, SeriesPoint } from './use-admin-analytics'

defineProps<{ points: readonly SeriesPoint[] | null; view: Granularity }>()
const emit = defineEmits<{ view: [view: Granularity] }>()
</script>

<template>
  <!-- A bar for each day, month, or year: how many different users were active in it. -->
  <UsageChartCard
    id="active"
    title="Active users"
    kind="bar"
    y-label="Active users"
    empty-text="No activity yet."
    :points="points"
    :view="view"
    @view="emit('view', $event)"
  />
</template>
