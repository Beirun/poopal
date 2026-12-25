<script setup lang="ts">
// The map no longer shows its own credit label, so the credit lives here. OpenStreetMap's licence
// requires it and CARTO asks for it. The wording and links are the ones the map style declares.
const OPENSTREETMAP = 'https://www.openstreetmap.org/copyright'
const CARTO = 'https://carto.com/about-carto/'
</script>

<template>
  <section aria-labelledby="about-title" class="flex flex-col gap-2">
    <h2 id="about-title" class="text-base font-semibold">About</h2>
    <p class="text-sm text-muted-foreground">
      Map data ©
      <a :href="OPENSTREETMAP" target="_blank" rel="noopener noreferrer" class="underline"
        >OpenStreetMap</a
      >
      contributors ©
      <a :href="CARTO" target="_blank" rel="noopener noreferrer" class="underline">CARTO</a>. Place
      search uses OpenStreetMap data.
    </p>
  </section>
</template>
