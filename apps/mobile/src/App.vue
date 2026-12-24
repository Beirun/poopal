<script setup lang="ts">
import { Toaster } from '@/components/ui/sonner'
import TabBar from '@/components/TabBar.vue'
</script>

<template>
  <main class="min-h-dvh bg-background text-foreground">
    <RouterView />
  </main>
  <TabBar />
  <Toaster position="top-center" />
</template>
