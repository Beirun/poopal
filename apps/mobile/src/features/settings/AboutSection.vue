<script setup lang="ts">
// The map no longer shows its own credit label, so the credit lives here. OpenStreetMap's licence requires it,
// and the map style's CC BY 4.0 design asks for the attribution the tile source returns: OpenFreeMap,
// OpenMapTiles, OpenStreetMap (src/lib/map-styles/NOTICE).
const OPENFREEMAP = 'https://openfreemap.org'
const OPENMAPTILES = 'https://www.openmaptiles.org/'
const OPENSTREETMAP = 'https://www.openstreetmap.org/copyright'
</script>

<template>
  <section aria-labelledby="about-title" class="flex flex-col gap-2">
    <h2 id="about-title" class="text-base font-semibold">About</h2>
    <p class="text-sm text-muted-foreground">
      Map by
      <a :href="OPENFREEMAP" target="_blank" rel="noopener noreferrer" class="underline"
        >OpenFreeMap</a
      >
      ©
      <a :href="OPENMAPTILES" target="_blank" rel="noopener noreferrer" class="underline"
        >OpenMapTiles</a
      >. Map data ©
      <a :href="OPENSTREETMAP" target="_blank" rel="noopener noreferrer" class="underline"
        >OpenStreetMap</a
      >
      contributors. Place search uses OpenStreetMap data.
    </p>
  </section>
</template>
