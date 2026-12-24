<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useSessionStore } from '@/features/auth/session'
import { getPosition } from '@/lib/geolocation'
import { locationsVersion } from '@/lib/locations-signal'
import LocationDetailsDrawer from './LocationDetailsDrawer.vue'
import SearchBar from './SearchBar.vue'
import ToiletMap from './ToiletMap.vue'
import type { Bounds } from './map-data'
import { useSearch, type SearchResult } from './use-search'
import { useToiletDetails, useToilets } from './use-toilets'

const session = useSessionStore()
const toilets = useToilets()
const detail = useToiletDetails(() => session.user?.id ?? null)
const search = useSearch()

// Central Manila until the device position is known, then the device position.
const center = ref({ lat: 14.5995, lng: 120.9842 })
const target = ref<{ lat: number; lng: number; zoom?: number } | null>(null)
const selectedId = ref<string | null>(null)
const drawerOpen = ref(false)

onMounted(async () => {
  const position = await getPosition()
  if (position) {
    center.value = position
    target.value = { ...position, zoom: 15 }
  }
})

const showEmpty = computed(
  () => toilets.loaded.value && !toilets.problem.value && toilets.points.value.length === 0,
)

function onMove(bounds: Bounds) {
  void toilets.load(bounds)
}

async function selectToilet(id: string) {
  selectedId.value = id
  drawerOpen.value = true
  await detail.open(id)
}

// A toilet was approved or decided: fetch the area again so the map is up to date.
watch(locationsVersion, () => void toilets.refresh())

watch(drawerOpen, (open) => {
  if (!open) {
    selectedId.value = null
    detail.close()
  }
})

function pick(result: SearchResult) {
  target.value = { lat: result.lat, lng: result.lng, zoom: 17 }
  search.clear()
  if (result.kind === 'toilet') void selectToilet(result.id)
}

async function onSubmit() {
  await search.submit()
  // A single result needs no choosing.
  if (search.results.value.length === 1) pick(search.results.value[0]!)
}
</script>

<template>
  <section class="fixed inset-0">
    <ToiletMap
      :points="toilets.points.value"
      :center="center"
      :target="target"
      :selected-id="selectedId"
      @select="selectToilet"
      @move="onMove"
    />

    <SearchBar v-model="search.query.value" @submit="onSubmit" />

    <ul
      v-if="search.results.value.length > 1"
      class="absolute inset-x-4 top-20 z-30 max-h-64 divide-y overflow-y-auto rounded-2xl border bg-background shadow-lg"
      aria-label="Search results"
    >
      <li v-for="result in search.results.value" :key="result.id">
        <button
          type="button"
          data-testid="search-result"
          class="touch-target w-full px-4 py-3 text-left text-sm"
          @click="pick(result)"
        >
          <span class="line-clamp-2">{{ result.label }}</span>
          <span class="text-xs text-muted-foreground">{{
            result.kind === 'toilet' ? 'Toilet' : 'Place'
          }}</span>
        </button>
      </li>
    </ul>
    <p
      v-else-if="search.empty.value"
      role="status"
      class="absolute inset-x-4 top-20 z-30 rounded-2xl border bg-background p-4 text-sm shadow-lg"
    >
      Nothing found. Try another name or address.
    </p>
    <p
      v-else-if="search.status.value === 'unavailable'"
      role="alert"
      class="absolute inset-x-4 top-20 z-30 rounded-2xl border bg-background p-4 text-sm shadow-lg"
    >
      Search isn't available right now.
    </p>

    <p
      v-if="showEmpty"
      role="status"
      class="absolute top-1/2 left-1/2 z-20 -translate-x-1/2 -translate-y-1/2 rounded-full border bg-background/90 px-4 py-2 text-sm shadow"
    >
      No toilets are saved nearby.
    </p>
    <div
      v-if="toilets.problem.value"
      role="alert"
      class="absolute inset-x-4 bottom-28 z-30 flex items-center justify-between gap-3 rounded-2xl border bg-background p-3 text-sm shadow-lg"
    >
      <span>Can't load toilets right now. You may be offline.</span>
      <button
        data-testid="retry"
        type="button"
        class="touch-target rounded-full border px-3"
        @click="toilets.retry()"
      >
        Try again
      </button>
    </div>

    <LocationDetailsDrawer
      v-model:open="drawerOpen"
      :details="detail.details.value"
      :problem="detail.problem.value"
      :local-entry="detail.localEntry.value"
      :is-admin="session.isAdmin"
    />
  </section>
</template>
