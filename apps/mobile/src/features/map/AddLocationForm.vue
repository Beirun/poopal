<script setup lang="ts">
import { NewLocationSchema, LIMITS } from '@poopal/shared'
import { X } from '@lucide/vue'
import { computed, reactive, ref, watch } from 'vue'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from '@/components/ui/drawer'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import type { PreparedPhoto } from '@/lib/photos'
import PhotoPicker from './PhotoPicker.vue'

const props = defineProps<{
  open: boolean
  pin: { lat: number; lng: number } | null
  /** The suggestion is being sent. */
  submitting: boolean
  /** Why the last attempt failed. The form stays open with everything the user entered. */
  error: string
  prepare: (file: File) => Promise<PreparedPhoto>
  upload: (photo: PreparedPhoto, report: (fraction: number) => void) => Promise<{ photoId: string }>
  /** Changes for each new suggestion, so the form starts empty. */
  resetKey?: number
}>()
const emit = defineEmits<{
  'update:open': [open: boolean]
  submit: [value: ReturnType<typeof NewLocationSchema.parse>]
}>()

const picker = ref<InstanceType<typeof PhotoPicker> | null>(null)
const fields = reactive({ hasBidet: false, floorNumber: '', nearby: '', otherDetails: '' })
const errors = ref<Partial<Record<'floorNumber' | 'nearby' | 'otherDetails', string>>>({})

function clear() {
  fields.hasBidet = false
  fields.floorNumber = ''
  fields.nearby = ''
  fields.otherDetails = ''
  errors.value = {}
  picker.value?.reset()
}

// A new suggestion starts with an empty form. Closing and reopening the same one keeps what was typed.
watch(() => props.resetKey, clear)

const pinText = computed(() =>
  props.pin ? `${props.pin.lat.toFixed(5)}, ${props.pin.lng.toFixed(5)}` : '',
)
const photosBusy = computed(() => picker.value?.busy ?? false)
const photosFailed = computed(() => picker.value?.hasFailed ?? false)
const blocked = computed(() => props.submitting || photosBusy.value)

/** An empty or blank field means "not given", which the API reads as nothing at all. */
const orNull = (text: string) => (text.trim() === '' ? null : text.trim())

function submit() {
  if (blocked.value || !props.pin) return
  const floorText = fields.floorNumber.trim()
  const candidate = {
    lat: props.pin.lat,
    lng: props.pin.lng,
    hasBidet: fields.hasBidet,
    floorNumber: floorText === '' ? null : Number(floorText),
    nearby: orNull(fields.nearby),
    otherDetails: orNull(fields.otherDetails),
    photoIds: picker.value?.photoIds ?? [],
  }
  errors.value = {}
  const parsed = NewLocationSchema.safeParse(candidate)
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const key = issue.path[0]
      if (key === 'floorNumber')
        errors.value.floorNumber =
          Number.isInteger(candidate.floorNumber) || candidate.floorNumber === null
            ? `The floor must be from ${LIMITS.floorMin} to ${LIMITS.floorMax}.`
            : 'The floor must be a whole number.'
      if (key === 'nearby')
        errors.value.nearby = `Keep this to ${LIMITS.nearbyMaxLength} characters or fewer.`
      if (key === 'otherDetails')
        errors.value.otherDetails = `Keep this to ${LIMITS.otherDetailsMaxLength.toLocaleString('en-US')} characters or fewer.`
    }
    return
  }
  if (photosFailed.value) return
  emit('submit', parsed.data)
}
</script>

<template>
  <Drawer :open="open" @update:open="emit('update:open', $event)">
    <DrawerContent
      class="data-[swipe-direction=down]:mt-0 data-[swipe-direction=down]:h-dvh data-[swipe-direction=down]:max-h-none data-[swipe-direction=down]:rounded-none"
    >
      <form class="flex h-full flex-col pt-safe pb-safe" novalidate @submit.prevent="submit">
        <header class="flex items-start justify-between gap-4 px-4 py-3">
          <div>
            <DrawerTitle class="text-lg font-semibold">Add a toilet</DrawerTitle>
            <DrawerDescription class="text-sm text-muted-foreground"
              >Pinned at {{ pinText }}. Everything below is optional.</DrawerDescription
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

        <div class="flex flex-1 flex-col gap-5 overflow-y-auto px-4 pb-4">
          <div class="flex items-center gap-3">
            <Checkbox id="has-bidet" v-model="fields.hasBidet" data-testid="has-bidet" />
            <Label for="has-bidet">Has a bidet</Label>
          </div>

          <div class="flex flex-col gap-2">
            <Label for="floor-number">Floor number</Label>
            <Input
              id="floor-number"
              v-model="fields.floorNumber"
              name="floorNumber"
              inputmode="numeric"
              placeholder="0 is ground level"
            />
            <p v-if="errors.floorNumber" role="alert" class="text-sm text-destructive">
              {{ errors.floorNumber }}
            </p>
          </div>

          <div class="flex flex-col gap-2">
            <Label for="nearby">Nearby</Label>
            <Input
              id="nearby"
              v-model="fields.nearby"
              name="nearby"
              placeholder="A landmark or a shop close by"
            />
            <p v-if="errors.nearby" role="alert" class="text-sm text-destructive">
              {{ errors.nearby }}
            </p>
          </div>

          <div class="flex flex-col gap-2">
            <Label for="other-details">Other details</Label>
            <Textarea
              id="other-details"
              v-model="fields.otherDetails"
              name="otherDetails"
              rows="3"
              placeholder="Opening hours, a fee, how to get in"
            />
            <p v-if="errors.otherDetails" role="alert" class="text-sm text-destructive">
              {{ errors.otherDetails }}
            </p>
          </div>

          <div class="flex flex-col gap-2">
            <Label for="photos">Photos</Label>
            <PhotoPicker ref="picker" :prepare="prepare" :upload="upload" />
          </div>

          <p v-if="error" role="alert" class="text-sm text-destructive">{{ error }}</p>
        </div>

        <footer class="p-4">
          <Button type="submit" class="touch-target w-full" :disabled="blocked">{{
            submitting ? 'Adding...' : 'Add Location'
          }}</Button>
        </footer>
      </form>
    </DrawerContent>
  </Drawer>
</template>
