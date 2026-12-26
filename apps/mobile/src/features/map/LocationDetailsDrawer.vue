<script setup lang="ts">
import type { LocationDetails } from '@poopal/shared'
import { Armchair, Droplets, Layers } from '@lucide/vue'
import { computed } from 'vue'
import type { DrawerOpenChangeDetails } from 'reka-ui'
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from '@/components/ui/drawer'
import EnteredHereIcon from './EnteredHereIcon.vue'
import { enteredHereView } from './entered-here'

const props = defineProps<{
  open: boolean
  details: LocationDetails | null
  /** Set when the toilet cannot be shown: it was removed, or it is not visible to this person. */
  problem: 'loading' | 'gone' | 'offline' | null
  localEntry: boolean
  isAdmin: boolean
}>()
const emit = defineEmits<{ 'update:open': [open: boolean] }>()

// The map stays usable while this drawer is open (FR-033a): a tap on the map is not a reason to close it. It
// closes by swiping it down, Escape or the back button, or by tapping another toilet (FR-033b).
function onOpenChange(open: boolean, details?: DrawerOpenChangeDetails) {
  if (!open && details?.reason === 'outside-press') {
    details.cancel()
    return
  }
  emit('update:open', open)
}

const view = computed(() =>
  props.details
    ? enteredHereView({
        serverCount: props.details.enteredHereCount,
        serverSays: props.details.viewerHasEntered,
        localEntry: props.localEntry,
        isAdmin: props.isAdmin,
      })
    : null,
)
const floor = computed(() => {
  const n = props.details?.floorNumber
  if (n === null || n === undefined) return null
  return n === 0 ? 'Ground floor' : n < 0 ? `Basement ${Math.abs(n)}` : `Floor ${n}`
})
</script>

<template>
  <!-- Not modal and not dimmed, so the map above can be dragged and its toilets tapped (FR-033a). -->
  <Drawer :open="open" :modal="false" @update:open="onOpenChange">
    <DrawerContent
      data-testid="details-drawer"
      :overlay="false"
      class="data-[swipe-direction=down]:mt-0 data-[swipe-direction=down]:h-[50dvh] data-[swipe-direction=down]:max-h-[50dvh]"
    >
      <div class="flex h-full flex-col overflow-y-auto px-4 pt-3 pb-safe">
        <div class="flex items-start gap-3 pb-3">
          <div class="min-w-0 flex-1">
            <DrawerTitle class="text-base leading-snug font-semibold">{{
              details?.addressText ?? 'Toilet'
            }}</DrawerTitle>
            <DrawerDescription class="sr-only">Details about this toilet</DrawerDescription>
          </div>
          <EnteredHereIcon v-if="view" :text="view.text" :active="view.active" />
        </div>

        <p v-if="problem === 'gone'" role="alert" class="text-sm text-muted-foreground">
          This toilet is no longer available.
        </p>
        <p v-else-if="problem === 'offline'" role="alert" class="text-sm text-muted-foreground">
          Can't load this toilet while you're offline.
        </p>
        <p v-else-if="problem === 'loading'" class="text-sm text-muted-foreground">Loading...</p>

        <dl v-else-if="details" class="flex flex-col gap-3 text-sm">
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
      </div>
    </DrawerContent>
  </Drawer>
</template>
