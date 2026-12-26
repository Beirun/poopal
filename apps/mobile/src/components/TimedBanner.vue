<script setup lang="ts">
import { X } from '@lucide/vue'
import { onBeforeUnmount, watch } from 'vue'

const props = withDefaults(
  defineProps<{
    open: boolean
    /** Change it to show the same banner again with a fresh countdown. */
    showKey?: number | string
    /** How long the banner stays, in milliseconds (FR-004b). */
    duration?: number
  }>(),
  { showKey: 0, duration: 5000 },
)
const emit = defineEmits<{ close: [] }>()

let timer: ReturnType<typeof setTimeout> | null = null
function stop() {
  if (timer) clearTimeout(timer)
  timer = null
}
function start() {
  stop()
  timer = setTimeout(() => {
    timer = null
    emit('close')
  }, props.duration)
}

watch(
  () => [props.open, props.showKey] as const,
  ([open]) => (open ? start() : stop()),
  { immediate: true },
)
onBeforeUnmount(stop)
</script>

<template>
  <!-- A banner: floats at the top of the screen, closes by itself after `duration`, and a bar along its bottom
       edge empties over that time (FR-004a, FR-004b). The parent places it, below the search bar on the map.
       The bar's duration is `!important` so it keeps running with reduced motion: it tells the time left
       rather than decorating. -->
  <div
    v-if="open"
    :key="showKey"
    role="alert"
    class="relative overflow-hidden rounded-2xl border bg-background text-sm shadow-lg"
  >
    <div class="flex items-center justify-between gap-3 p-3 pr-1">
      <div class="min-w-0 flex-1"><slot /></div>
      <span class="flex shrink-0 items-center gap-1">
        <slot name="actions" />
        <button
          type="button"
          aria-label="Close"
          class="touch-target flex items-center justify-center rounded-full text-muted-foreground"
          @click="emit('close')"
        >
          <X class="size-4" aria-hidden="true" />
        </button>
      </span>
    </div>
    <div
      data-testid="banner-countdown"
      aria-hidden="true"
      class="banner-countdown absolute inset-x-0 bottom-0 h-1 origin-left bg-foreground/60"
      :style="{ animationDuration: `${duration}ms !important` }"
    />
  </div>
</template>

<style scoped>
@keyframes banner-countdown {
  from {
    transform: scaleX(1);
  }
  to {
    transform: scaleX(0);
  }
}
.banner-countdown {
  animation-name: banner-countdown;
  animation-timing-function: linear;
  animation-fill-mode: forwards;
}
</style>
