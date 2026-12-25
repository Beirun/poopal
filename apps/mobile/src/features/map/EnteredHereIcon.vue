<script setup lang="ts">
import { Toilet } from '@lucide/vue'
import { computed } from 'vue'

const props = defineProps<{ text: string; active: boolean }>()
const label = computed(() => `${props.text}${props.active ? ', including you' : ''}`)
</script>

<template>
  <!-- A display only. It is not a button, and tapping it does nothing (FR-035). -->
  <div
    data-testid="entered-here"
    :data-active="active"
    role="img"
    :aria-label="label"
    class="ml-auto flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm"
    :class="
      active
        ? 'border-foreground bg-foreground text-background'
        : 'border-border text-muted-foreground opacity-60'
    "
  >
    <Toilet class="size-4" aria-hidden="true" />
    <span>{{ text }}</span>
  </div>
</template>
