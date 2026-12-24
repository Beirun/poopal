<script setup lang="ts">
import type { MapPoint } from '@poopal/shared'
import * as MapLibre from 'maplibre-gl'
import { Map, MapControls } from '@/components/ui/map'
import type { Bounds } from './map-data'
import ToiletLayer from './ToiletLayer.vue'
import { configureMapWorker } from './worker'

defineProps<{
  points: readonly MapPoint[]
  center: { lat: number; lng: number }
  /** Moves the map here whenever it changes. */
  target?: { lat: number; lng: number; zoom?: number } | null
  selectedId?: string | null
}>()
const emit = defineEmits<{ select: [id: string]; move: [bounds: Bounds] }>()

// Before any map is created.
configureMapWorker(MapLibre)
</script>

<template>
  <Map class="size-full" :center="[center.lng, center.lat]" :zoom="14">
    <ToiletLayer
      :points="points"
      :target="target ?? null"
      :selected-id="selectedId ?? null"
      @select="emit('select', $event)"
      @move="emit('move', $event)"
    />
    <MapControls position="bottom-left" :show-zoom="true" :show-locate="true" />
  </Map>
</template>
