<script setup lang="ts">
import ActiveUsersChart from './ActiveUsersChart.vue'
import RegisteredUsersChart from './RegisteredUsersChart.vue'
import StatCard from './StatCard.vue'
import { useAdminAnalytics } from './use-admin-analytics'

const analytics = useAdminAnalytics()
const { summary } = analytics
</script>

<template>
  <!-- What an admin sees in place of the personal tracker (FR-059). Only totals and counts, never a person (FR-067). -->
  <section data-testid="admin-dashboard" class="pb-tabbar flex flex-col gap-5 px-4 pt-safe">
    <h1 class="pt-4 text-lg font-semibold">Dashboard</h1>

    <p
      v-if="analytics.problem.value"
      role="alert"
      class="flex items-center justify-between gap-3 rounded-xl border p-3 text-sm text-muted-foreground"
    >
      <span>Can't load the figures. You may be offline.</span>
      <button
        type="button"
        data-testid="analytics-retry"
        class="touch-target rounded-full border px-3"
        @click="analytics.refresh()"
      >
        Try again
      </button>
    </p>

    <div class="grid grid-cols-2 gap-3">
      <StatCard
        data-testid="stat-active-today"
        label="Users active today"
        :value="summary?.activeUsersToday ?? null"
      />
      <StatCard
        data-testid="stat-new-today"
        label="New users today"
        :value="summary?.newUsersToday ?? null"
      />
      <StatCard
        data-testid="stat-total-locations"
        label="Total locations"
        :value="summary?.totalLocations ?? null"
      />
      <StatCard
        data-testid="stat-pending-locations"
        label="Suggested locations"
        :value="summary?.pendingLocations ?? null"
      />
    </div>

    <RegisteredUsersChart
      :points="analytics.registered.value"
      :view="analytics.registeredView.value"
      @view="analytics.choose('registered', $event)"
    />
    <ActiveUsersChart
      :points="analytics.active.value"
      :view="analytics.activeView.value"
      @view="analytics.choose('active', $event)"
    />
  </section>
</template>
