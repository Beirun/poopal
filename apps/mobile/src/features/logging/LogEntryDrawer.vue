<script setup lang="ts">
import { House, MapPinOff, Toilet, X } from '@lucide/vue'
import { computed, ref, watch } from 'vue'
import { Button } from '@/components/ui/button'
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from '@/components/ui/drawer'
import { getPosition } from '@/lib/geolocation'
import { services } from '@/lib/services'
import type { Place } from '@/lib/local-db/entry-repo'
import {
  buildPlaceList,
  formatDistance,
  loadPlaces,
  type PlaceProblem,
  type PlaceRow,
} from './place-list'
import type { NearbyPoint } from '@poopal/shared'

const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ 'update:open': [open: boolean]; save: [place: Place] }>()

const nearby = ref<NearbyPoint[]>([])
const problem = ref<PlaceProblem | null>(null)
const selectedId = ref<string | null>(null)
/** Set on the first tap of Save entry, so repeated taps cannot save twice (FR-020). */
const saving = ref(false)

const list = computed(() => buildPlaceList({ nearby: nearby.value, problem: problem.value }))
const selected = computed<PlaceRow | undefined>(() =>
  list.value.rows.find((row) => row.id === selectedId.value),
)

async function refresh() {
  selectedId.value = null
  saving.value = false
  const result = await loadPlaces({
    getPosition,
    fetchNearby: ({ lat, lng }) =>
      services().api.get(`/v1/locations/nearby?lat=${lat}&lng=${lng}&limit=10`),
  })
  nearby.value = result.nearby
  problem.value = result.problem
}

watch(
  () => props.open,
  (open) => {
    if (open) void refresh()
  },
  { immediate: true },
)

function save() {
  const row = selected.value
  if (!row || saving.value) return
  saving.value = true
  emit(
    'save',
    row.kind === 'location'
      ? { kind: 'location', locationId: row.locationId, label: row.label }
      : { kind: row.kind },
  )
}
</script>

<template>
  <Drawer :open="open" @update:open="emit('update:open', $event)">
    <DrawerContent
      class="data-[swipe-direction=down]:mt-0 data-[swipe-direction=down]:h-dvh data-[swipe-direction=down]:max-h-none data-[swipe-direction=down]:rounded-none"
    >
      <div class="flex h-full flex-col pt-safe pb-safe">
        <header class="flex items-start justify-between gap-4 px-4 py-3">
          <div>
            <DrawerTitle class="text-lg font-semibold">Where are you?</DrawerTitle>
            <DrawerDescription class="text-sm text-muted-foreground"
              >Pick the place for this entry.</DrawerDescription
            >
          </div>
          <button
            type="button"
            class="touch-target flex items-center justify-center rounded-full"
            aria-label="Close"
            @click="emit('update:open', false)"
          >
            <X class="size-5" aria-hidden="true" />
          </button>
        </header>

        <div class="flex-1 overflow-y-auto px-4">
          <div
            role="radiogroup"
            aria-label="Place"
            class="flex flex-col divide-y rounded-xl border"
          >
            <button
              v-for="row in list.rows"
              :key="row.id"
              type="button"
              role="radio"
              :aria-checked="selectedId === row.id"
              :aria-label="row.label"
              class="touch-target flex items-center gap-3 p-3 text-left"
              :class="selectedId === row.id ? 'bg-accent' : ''"
              @click="selectedId = row.id"
            >
              <House v-if="row.kind === 'home'" class="size-5 shrink-0" aria-hidden="true" />
              <MapPinOff
                v-else-if="row.kind === 'unpinned'"
                class="size-5 shrink-0"
                aria-hidden="true"
              />
              <Toilet v-else class="size-5 shrink-0" aria-hidden="true" />
              <span class="min-w-0 flex-1 truncate">{{ row.label }}</span>
              <span v-if="row.kind === 'location'" class="shrink-0 text-xs text-muted-foreground">{{
                formatDistance(row.distanceMeters)
              }}</span>
            </button>
          </div>
          <p v-if="list.note" class="px-1 pt-3 text-sm text-muted-foreground">{{ list.note }}</p>
        </div>

        <footer class="p-4">
          <Button class="touch-target w-full" :disabled="!selected || saving" @click="save"
            >Save entry</Button
          >
        </footer>
      </div>
    </DrawerContent>
  </Drawer>
</template>
