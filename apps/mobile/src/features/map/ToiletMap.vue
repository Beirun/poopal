<script setup lang="ts">
import type { MapPoint } from '@poopal/shared'
import * as MapLibre from 'maplibre-gl'
import { Map } from '@/components/ui/map'
import type { Bounds, MapTarget } from './map-data'
import ToiletLayer from './ToiletLayer.vue'
import { configureMapWorker } from './worker'

defineProps<{
  points: readonly MapPoint[]
  center: { lat: number; lng: number }
  /** Moves the map here whenever it changes. */
  target?: MapTarget | null
  selectedId?: string | null
  /** The user is placing a pin, so taps mean "pin here". */
  pinning?: boolean
  /** The pin they have placed so far. */
  pin?: { lat: number; lng: number } | null
}>()
const emit = defineEmits<{
  select: [id: string]
  move: [bounds: Bounds]
  tap: [point: { lat: number; lng: number }]
  interact: []
}>()

// Before any map is created.
configureMapWorker(MapLibre)
</script>

<template>
  <!-- eslint-disable vue/attribute-hyphenation -- MapLibre reads this option by its camelCase name -->
  <!--
    No zoom buttons, locate button, or credit label. Pinch and scroll still zoom.
    Map.vue hands extra attributes to MapLibre with their names unchanged, so this one must be camelCase.
  -->
  <Map class="size-full" :center="[center.lng, center.lat]" :zoom="14" :attributionControl="false">
    <ToiletLayer
      :points="points"
      :target="target ?? null"
      :selected-id="selectedId ?? null"
      :pinning="pinning ?? false"
      :pin="pin ?? null"
      @select="emit('select', $event)"
      @move="emit('move', $event)"
      @tap="emit('tap', $event)"
      @interact="emit('interact')"
    />
  </Map>
</template>
