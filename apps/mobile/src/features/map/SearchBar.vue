<script setup lang="ts">
import { Search } from '@lucide/vue'
import { motion } from 'motion-v'
import { Input } from '@/components/ui/input'
import { DURATION, TRANSITION } from '@/lib/motion'

const query = defineModel<string>({ required: true })
defineProps<{ hidden?: boolean }>()
const emit = defineEmits<{ submit: [] }>()
</script>

<template>
  <!-- A floating pill with the search icon at its right, inside, below a phone's status bar (`--safe-top`). It searches on submit, never as you type.
       While a toilet is being added it slides up and out, and cannot be tapped or tabbed to (FR-040). -->
  <motion.form
    data-testid="search-bar"
    :data-hidden="hidden ? 'true' : 'false'"
    :aria-hidden="hidden ? 'true' : undefined"
    :inert="hidden"
    :animate="{ y: hidden ? -120 : 0, opacity: hidden ? 0 : 1 }"
    :initial="false"
    :transition="TRANSITION(DURATION.base)"
    class="absolute top-[calc(1rem+var(--safe-top))] right-4 left-4 z-30 flex items-center gap-2 rounded-full border bg-background px-4 shadow-lg"
    :class="hidden ? 'pointer-events-none' : ''"
    role="search"
    @submit.prevent="emit('submit')"
  >
    <Input
      v-model="query"
      type="search"
      name="q"
      placeholder="Search for a place or a toilet"
      aria-label="Search for a place or a toilet"
      autocomplete="off"
      enterkeyhint="search"
      :tabindex="hidden ? -1 : undefined"
      class="h-11 flex-1 border-0 bg-transparent px-0 shadow-none focus-visible:ring-0 dark:bg-transparent"
    />
    <button
      data-testid="search-submit"
      type="submit"
      :tabindex="hidden ? -1 : undefined"
      class="touch-target flex items-center justify-center"
      aria-label="Search"
    >
      <Search class="size-5" aria-hidden="true" />
    </button>
  </motion.form>
</template>
