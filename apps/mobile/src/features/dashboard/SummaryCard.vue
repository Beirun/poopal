<script setup lang="ts">
defineProps<{ count: number; label: string }>()
</script>

<template>
  <div class="rounded-2xl border bg-card p-6 text-card-foreground">
    <p class="text-sm text-muted-foreground">{{ label }}</p>
    <p data-testid="count" class="text-6xl font-semibold tabular-nums">{{ count }}</p>
    <p class="text-sm text-muted-foreground">{{ count === 1 ? 'poop' : 'poops' }}</p>
  </div>
</template>
