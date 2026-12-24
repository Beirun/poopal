<script setup lang="ts">
import { ChartNoAxesColumn, Map, Settings } from '@lucide/vue'
import { motion } from 'motion-v'
import { useRoute } from 'vue-router'
import { useChrome } from '@/stores/chrome'
import { DURATION, TRANSITION } from '@/lib/motion'

const tabs = [
  { to: '/dashboard', label: 'Dashboard', icon: ChartNoAxesColumn },
  { to: '/map', label: 'Map', icon: Map },
  { to: '/settings', label: 'Settings', icon: Settings },
] as const

const route = useRoute()
const chrome = useChrome()
const isActive = (to: string) => route.path === to || route.path.startsWith(`${to}/`)
</script>

<template>
  <!-- It slides down and out of reach while something asks it to hide, such as adding a toilet (FR-040). -->
  <motion.nav
    aria-label="Main"
    :data-hidden="chrome.tabBarHidden"
    :aria-hidden="chrome.tabBarHidden ? 'true' : undefined"
    :inert="chrome.tabBarHidden"
    :animate="{ y: chrome.tabBarHidden ? 120 : 0, opacity: chrome.tabBarHidden ? 0 : 1 }"
    :initial="false"
    :transition="TRANSITION(DURATION.base)"
    class="fixed bottom-[calc(1rem+var(--safe-bottom))] left-1/2 z-40 flex -translate-x-1/2 gap-1 rounded-full border bg-background/90 p-1 shadow-lg backdrop-blur"
    :class="chrome.tabBarHidden ? 'pointer-events-none' : ''"
  >
    <RouterLink
      v-for="tab in tabs"
      :key="tab.to"
      :to="tab.to"
      class="relative flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full px-4 text-sm font-medium"
      :class="isActive(tab.to) ? 'text-primary-foreground' : 'text-muted-foreground'"
    >
      <motion.span
        v-if="isActive(tab.to)"
        layout-id="tab-pill"
        class="absolute inset-0 rounded-full bg-primary"
        :transition="TRANSITION(DURATION.base)"
      />
      <component :is="tab.icon" class="relative size-4" aria-hidden="true" />
      <span class="relative">{{ tab.label }}</span>
    </RouterLink>
  </motion.nav>
</template>
