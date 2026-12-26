<script setup lang="ts">
import { Toilet, UserRound } from '@lucide/vue'
import { motion } from 'motion-v'
import { DURATION, TRANSITION } from '@/lib/motion'

defineProps<{ hidden?: boolean }>()
const emit = defineEmits<{ open: [] }>()
</script>

<template>
  <!-- At the bottom right, right above the add button, with the same size and colors: a toilet with a small
       person where the add button has its plus (FR-048). It shrinks and fades away while a toilet is being
       added, staying on screen so the page never scrolls sideways, and cannot be tapped or tabbed to then
       (FR-040). -->
  <motion.button
    type="button"
    data-testid="list-button"
    aria-label="Locations"
    :data-hidden="hidden ? 'true' : 'false'"
    :aria-hidden="hidden ? 'true' : undefined"
    :inert="hidden"
    :tabindex="hidden ? -1 : undefined"
    :animate="{ scale: hidden ? 0.6 : 1, opacity: hidden ? 0 : 1 }"
    :initial="false"
    :transition="TRANSITION(DURATION.base)"
    class="touch-target fixed right-4 bottom-[calc(10rem+var(--safe-bottom))] z-40 flex size-14 items-center justify-center rounded-full border bg-background text-foreground shadow-lg"
    :class="hidden ? 'pointer-events-none' : ''"
    @click="emit('open')"
  >
    <span class="relative">
      <Toilet class="size-6" data-testid="icon-toilet" aria-hidden="true" />
      <UserRound
        class="absolute -top-1.5 -right-2 size-3.5 rounded-full bg-background stroke-[3]"
        data-testid="icon-person"
        aria-hidden="true"
      />
    </span>
  </motion.button>
</template>
