<script setup lang="ts">
import * as MapLibre from 'maplibre-gl'
import { Map, MapMarker, MarkerContent } from '@/components/ui/map'
import { configureMapWorker } from './worker'

defineProps<{ lat: number; lng: number }>()

// Before any map is created.
configureMapWorker(MapLibre)
</script>

<template>
  <!-- eslint-disable vue/attribute-hyphenation -- MapLibre reads these options by their camelCase names -->
  <!-- A small map that only shows where the toilet is. It does not pan, zoom, or take taps, so it never fights the drawer's own scrolling. -->
  <Map
    class="size-full"
    :center="[lng, lat]"
    :zoom="16"
    :interactive="false"
    :attributionControl="false"
  >
    <MapMarker :longitude="lng" :latitude="lat">
      <MarkerContent>
        <div
          data-testid="pin"
          class="size-5 rounded-full border-2 border-background bg-foreground shadow-lg ring-4 ring-foreground/20"
        />
      </MarkerContent>
    </MapMarker>
  </Map>
</template>
