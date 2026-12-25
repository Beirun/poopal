<script setup lang="ts">
import { List } from '@lucide/vue'
import { motion } from 'motion-v'
import { DURATION, TRANSITION } from '@/lib/motion'

defineProps<{ hidden?: boolean }>()
const emit = defineEmits<{ open: [] }>()
</script>

<template>
  <!-- A floating circle at the left of the search bar, below a phone's status bar (`--safe-top`). It slides away with the search bar while a toilet is
       being added, and cannot be tapped or tabbed to then (FR-040). -->
  <motion.button
    type="button"
    data-testid="list-button"
    aria-label="Locations"
    :data-hidden="hidden ? 'true' : 'false'"
    :aria-hidden="hidden ? 'true' : undefined"
    :inert="hidden"
    :tabindex="hidden ? -1 : undefined"
    :animate="{ y: hidden ? -120 : 0, opacity: hidden ? 0 : 1 }"
    :initial="false"
    :transition="TRANSITION(DURATION.base)"
    class="absolute top-[calc(1rem+var(--safe-top))] left-4 z-30 flex size-12 items-center justify-center rounded-full border bg-background/95 shadow-lg backdrop-blur"
    :class="hidden ? 'pointer-events-none' : ''"
    @click="emit('open')"
  >
    <List class="size-5" aria-hidden="true" />
  </motion.button>
</template>
