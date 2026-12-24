<script setup lang="ts">
import { useRoute } from 'vue-router'
import { Toaster } from '@/components/ui/sonner'
import TabBar from '@/components/TabBar.vue'

const route = useRoute()
</script>

<template>
  <main class="min-h-dvh bg-background text-foreground">
    <RouterView />
  </main>
  <TabBar v-if="!route.meta.hideTabBar" />
  <Toaster position="top-center" />
</template>
