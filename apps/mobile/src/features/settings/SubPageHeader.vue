<script setup lang="ts">
import { ArrowLeft } from '@lucide/vue'
import { RouterLink } from 'vue-router'

defineProps<{ title: string; back: string; backLabel: string }>()
</script>

<template>
  <!-- The header of a screen opened from another one in Settings, with its way back (FR-074). -->
  <header class="flex items-center gap-2 pt-4">
    <RouterLink
      :to="back"
      class="touch-target flex items-center justify-center rounded-full"
      :aria-label="backLabel"
    >
      <ArrowLeft class="size-5" aria-hidden="true" />
    </RouterLink>
    <h1 class="text-lg font-semibold">{{ title }}</h1>
  </header>
</template>
