<script setup lang="ts">
import { ArrowLeft, Toilet } from '@lucide/vue'
import { computed, onMounted } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import DayList from '@/components/DayList.vue'
import EmptyMascot from '@/components/EmptyMascot.vue'
import { Badge } from '@/components/ui/badge'
import { groupByDay } from '@/lib/day-groups'
import ListDetailsView from '@/features/map/ListDetailsView.vue'
import { statusBadge } from '@/features/map/list-labels'
import { useSuggestionHistory } from './use-suggestion-history'

const route = useRoute()
const router = useRouter()
const history = useSuggestionHistory()
const now = new Date()

const groups = computed(() => groupByDay(history.items.value, (item) => new Date(item.createdAt)))
const selectedTitle = computed(
  () =>
    history.details.value?.addressText ??
    history.items.value.find((i) => i.id === history.selectedId.value)?.addressText ??
    'Toilet',
)

/**
 * Opens the Map tab on the pin (FR-052g). This screen remembers which details were open first, so going back
 * from the map, with its Back button or the device's, returns to them.
 */
async function viewInMap(place: { id: string; lat: number; lng: number }) {
  await router.replace({ query: { open: place.id } })
  await router.push({
    path: '/map',
    query: { view: place.id, lat: String(place.lat), lng: String(place.lng), from: 'suggestions' },
  })
}

function back() {
  history.back()
  void router.replace({ query: {} })
}

onMounted(() => {
  void history.load()
  const open = route.query.open
  if (typeof open === 'string' && open) void history.select(open)
})
</script>

<template>
  <!-- The user's own suggestions, by day, each with its status (US10; FR-052e to FR-052h). -->
  <section class="pb-tabbar flex h-dvh flex-col pt-safe">
    <header class="flex items-center gap-2 px-4 pt-4 pb-2">
      <RouterLink
        to="/settings"
        class="touch-target flex items-center justify-center rounded-full"
        aria-label="Back to Settings"
      >
        <ArrowLeft class="size-5" aria-hidden="true" />
      </RouterLink>
      <h1 class="text-lg font-semibold">Suggestion History</h1>
    </header>

    <div class="relative flex min-h-0 flex-1 flex-col">
      <div
        class="flex min-h-0 flex-1 flex-col"
        :aria-hidden="history.selectedId.value ? 'true' : undefined"
        :inert="history.selectedId.value ? true : undefined"
      >
        <p
          v-if="history.status.value === 'offline'"
          role="alert"
          class="flex items-center justify-between gap-3 px-4 py-3 text-sm text-muted-foreground"
        >
          <span>Can't load your suggestions. You may be offline.</span>
          <button
            type="button"
            class="touch-target rounded-full border px-3"
            @click="history.load()"
          >
            Try again
          </button>
        </p>
        <p
          v-else-if="history.status.value === 'loading' && history.items.value.length === 0"
          role="status"
          class="px-4 py-3 text-sm text-muted-foreground"
        >
          Loading...
        </p>
        <div
          v-else-if="history.status.value === 'ready' && history.items.value.length === 0"
          data-testid="history-empty"
          role="status"
          class="flex flex-col items-center gap-3 px-4 pt-12 pb-6 text-center text-sm text-muted-foreground"
        >
          <EmptyMascot class="h-32 w-auto" />
          <p>
            You have no suggestions yet. Add one with the add button on the
            <RouterLink to="/map" class="underline">Map tab</RouterLink>.
          </p>
        </div>

        <DayList
          v-if="history.items.value.length"
          :groups="groups"
          :now="now"
          :active="!history.selectedId.value"
          first-label="First suggestion"
          scroll-test-id="history-scroll"
        >
          <template #item="{ item }">
            <li>
              <button
                type="button"
                data-testid="history-row"
                :data-id="item.id"
                class="touch-target flex w-full min-w-0 items-center gap-3 p-3 text-left"
                @click="history.select(item.id)"
              >
                <Toilet class="size-5 shrink-0" aria-hidden="true" />
                <span data-testid="history-row-text" class="min-w-0 flex-1 truncate text-sm">{{
                  item.addressText
                }}</span>
                <Badge
                  data-testid="row-status"
                  :variant="statusBadge(item.status).variant"
                  class="shrink-0"
                  >{{ statusBadge(item.status).label }}</Badge
                >
              </button>
            </li>
          </template>
        </DayList>
      </div>

      <!-- The details slide in over the list from the right, as in the map's list (FR-052g, FR-051). -->
      <Transition name="details-slide">
        <div
          v-if="history.selectedId.value"
          data-testid="details-slide"
          class="absolute inset-0 flex flex-col bg-background"
        >
          <div class="px-2 pb-1">
            <button
              type="button"
              class="touch-target flex items-center gap-1 rounded-full px-2 text-sm"
              aria-label="Back to the list"
              @click="back"
            >
              <ArrowLeft class="size-5" aria-hidden="true" />
            </button>
          </div>
          <ListDetailsView
            :details="history.details.value"
            :problem="history.detailsProblem.value"
            :title="selectedTitle"
            show-status
            @view-in-map="viewInMap"
          />
        </div>
      </Transition>
    </div>
  </section>
</template>

<style scoped>
.details-slide-enter-active {
  animation: details-slide-in 250ms cubic-bezier(0.32, 0.72, 0, 1);
}
.details-slide-leave-active {
  animation: details-slide-out 200ms ease-in;
}
@keyframes details-slide-in {
  from {
    transform: translateX(100%);
  }
  to {
    transform: none;
  }
}
@keyframes details-slide-out {
  from {
    transform: none;
  }
  to {
    transform: translateX(100%);
  }
}
</style>
