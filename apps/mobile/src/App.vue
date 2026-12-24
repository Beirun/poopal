<script setup lang="ts">
import { useRoute } from 'vue-router'
import { Toaster } from '@/components/ui/sonner'
import TabBar from '@/components/TabBar.vue'

const route = useRoute()
</script>

<template>
  <main class="min-h-dvh bg-background text-foreground">
    <!-- A short fade between screens (FR-004, scenario 2). Opacity only: a transform would make the map's fixed
         layout jump while it runs. The stylesheet turns it off for people who ask for less motion. -->
    <RouterView v-slot="{ Component }">
      <Transition name="screen" mode="out-in">
        <component :is="Component" />
      </Transition>
    </RouterView>
  </main>
  <TabBar v-if="!route.meta.hideTabBar" />
  <Toaster />
</template>
