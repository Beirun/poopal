<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  label: string
  /** Null while the figure is still arriving. */
  value: number | null
}>()
const shown = computed(() => (props.value === null ? '—' : props.value.toLocaleString('en-US')))
</script>

<template>
  <div class="flex flex-col gap-1 rounded-xl border p-4" :aria-busy="value === null">
    <p class="text-sm text-muted-foreground">{{ label }}</p>
    <p data-testid="stat-value" class="text-3xl font-semibold tabular-nums">{{ shown }}</p>
  </div>
</template>
