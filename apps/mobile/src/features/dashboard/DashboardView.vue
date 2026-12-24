<script setup lang="ts">
import { useSessionStore } from '@/features/auth/session'
import AdminDashboard from './AdminDashboard.vue'
import TrackerDashboard from './TrackerDashboard.vue'

const session = useSessionStore()
</script>

<template>
  <!-- Admins see usage analytics instead of the personal tracker (User Story 8). -->
  <AdminDashboard v-if="session.isAdmin" />
  <TrackerDashboard v-else />
</template>
