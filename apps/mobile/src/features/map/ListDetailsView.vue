<script setup lang="ts">
import type { LocationDetails } from '@poopal/shared'
import { Armchair, Droplets, Layers } from '@lucide/vue'
import { computed } from 'vue'
import { Badge } from '@/components/ui/badge'
import PinMap from './PinMap.vue'
import { floorLabel, statusBadge } from './list-labels'

const props = defineProps<{
  details: LocationDetails | null
  /** Set while the details are not shown: still loading, removed, or no connection. */
  problem: 'loading' | 'gone' | 'offline' | null
  /** What the tapped row said, shown until the details arrive. */
  title: string
  /** Shows the status pill. Suggestion History does; the pending-only list does not (FR-051). */
  showStatus?: boolean
}>()
const emit = defineEmits<{ viewInMap: [place: { id: string; lat: number; lng: number }] }>()

const floor = computed(() => floorLabel(props.details?.floorNumber))
const status = computed(() => (props.details ? statusBadge(props.details.status) : null))
</script>

<template>
  <div data-testid="list-details" class="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pb-4">
    <p v-if="problem === 'gone'" role="alert" class="text-sm text-muted-foreground">
      This toilet is no longer available.
    </p>
    <p v-else-if="problem === 'offline'" role="alert" class="text-sm text-muted-foreground">
      Can't load this toilet while you're offline.
    </p>
    <template v-else-if="problem === 'loading' || !details">
      <h3 class="text-base leading-snug font-semibold">{{ title }}</h3>
      <p class="pt-3 text-sm text-muted-foreground">Loading...</p>
    </template>

    <template v-else>
      <div class="relative h-48 shrink-0 overflow-hidden rounded-2xl border">
        <div
          class="size-full"
          role="img"
          :aria-label="`Map showing where ${details.addressText} is`"
        >
          <PinMap :key="`${details.lat},${details.lng}`" :lat="details.lat" :lng="details.lng" />
        </div>
        <!-- A light veil over the small map, with a way to see the pin on the full map (FR-051a). -->
        <div
          data-testid="details-map-overlay"
          class="absolute inset-0 flex items-center justify-center bg-background/40"
        >
          <button
            type="button"
            data-testid="view-in-map"
            class="touch-target rounded-full border bg-background px-4 text-sm font-medium shadow-lg"
            @click="emit('viewInMap', { id: details.id, lat: details.lat, lng: details.lng })"
          >
            View in Map
          </button>
        </div>
      </div>

      <div class="flex items-start gap-3 pt-4">
        <h3 class="min-w-0 flex-1 text-base leading-snug font-semibold">
          {{ details.addressText }}
        </h3>
        <Badge
          v-if="status && showStatus"
          data-testid="details-status"
          :variant="status.variant"
          class="shrink-0"
          >{{ status.label }}</Badge
        >
      </div>

      <dl class="flex flex-col gap-3 pt-4 text-sm">
        <div class="flex items-center gap-2">
          <Droplets class="size-4 shrink-0" aria-hidden="true" />
          <dt class="sr-only">Bidet</dt>
          <dd>{{ details.hasBidet ? 'Has a bidet' : 'No bidet' }}</dd>
        </div>
        <div v-if="floor" class="flex items-center gap-2">
          <Layers class="size-4 shrink-0" aria-hidden="true" />
          <dt class="sr-only">Floor</dt>
          <dd>{{ floor }}</dd>
        </div>
        <div v-if="details.nearby" class="flex items-start gap-2">
          <Armchair class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <div>
            <dt class="text-xs text-muted-foreground">Nearby</dt>
            <dd>{{ details.nearby }}</dd>
          </div>
        </div>
        <div v-if="details.otherDetails">
          <dt class="text-xs text-muted-foreground">Other details</dt>
          <dd>{{ details.otherDetails }}</dd>
        </div>
        <ul
          v-if="details.photos.length"
          class="flex gap-2 overflow-x-auto pb-1"
          aria-label="Photos"
        >
          <li v-for="photo in details.photos" :key="photo.id" class="shrink-0">
            <img
              :src="photo.url"
              alt="Photo of the toilet"
              class="h-24 w-24 rounded-lg object-cover"
              loading="lazy"
            />
          </li>
        </ul>
      </dl>
    </template>
  </div>
</template>
