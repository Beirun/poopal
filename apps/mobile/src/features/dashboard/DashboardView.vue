<script setup lang="ts">
import { useSessionStore } from '@/features/auth/session'
import TrackerDashboard from './TrackerDashboard.vue'

const session = useSessionStore()
</script>

<template>
  <!-- Admins see usage analytics instead of the personal tracker (User Story 8). -->
  <section v-if="session.isAdmin" class="pb-tabbar px-4 pt-safe">
    <h1 class="py-4 text-lg font-semibold">Dashboard</h1>
  </section>
  <TrackerDashboard v-else />
</template>
