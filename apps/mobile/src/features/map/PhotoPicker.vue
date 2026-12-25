<script setup lang="ts">
import { LIMITS } from '@poopal/shared'
import { ImagePlus, RotateCcw, X } from '@lucide/vue'
import { computed, onBeforeUnmount, reactive, ref } from 'vue'
import { checkPhotoFile, type PreparedPhoto } from '@/lib/photos'

type Status = 'preparing' | 'uploading' | 'done' | 'failed'
interface Item {
  key: string
  status: Status
  preview: string
  progress: number
  photoId: string | null
  photo: PreparedPhoto | null
  error: string
}

const props = defineProps<{
  /** Shrinks a chosen picture so it is ready to upload. */
  prepare: (file: File) => Promise<PreparedPhoto>
  /** Uploads a prepared picture, reporting progress from 0 to 1. Resolves with the photo's id. */
  upload: (photo: PreparedPhoto, report: (fraction: number) => void) => Promise<{ photoId: string }>
}>()

const items = ref<Item[]>([])
const message = ref('')
const input = ref<HTMLInputElement | null>(null)

/** The ids to send with the suggestion, in the order shown. Only pictures that finished uploading count. */
const photoIds = computed(() =>
  items.value.filter((i) => i.status === 'done' && i.photoId).map((i) => i.photoId!),
)
/** True while anything is still being prepared or uploaded. */
const busy = computed(() =>
  items.value.some((i) => i.status === 'preparing' || i.status === 'uploading'),
)
const hasFailed = computed(() => items.value.some((i) => i.status === 'failed'))
const full = computed(() => items.value.length >= LIMITS.photosPerLocation)

defineExpose({ photoIds, busy, hasFailed, reset })

function reset() {
  for (const item of items.value) URL.revokeObjectURL(item.preview)
  items.value = []
  message.value = ''
}
onBeforeUnmount(reset)

async function transfer(item: Item) {
  try {
    if (!item.photo) throw new Error('This picture is not ready.')
    item.status = 'uploading'
    item.progress = 0
    const { photoId } = await props.upload(
      item.photo,
      (fraction) => (item.progress = Math.round(fraction * 100)),
    )
    item.photoId = photoId
    item.status = 'done'
    item.progress = 100
  } catch (error) {
    item.status = 'failed'
    item.error = error instanceof Error ? error.message : 'Could not upload the picture.'
  }
}

async function add(file: File) {
  const check = checkPhotoFile(file)
  if (!check.ok) {
    message.value = check.message
    return
  }
  // reactive() gives the object Vue watches. Changing a plain copy later would not update the screen.
  const item = newItem(file)
  items.value.push(item)
  try {
    item.photo = await props.prepare(file)
  } catch (error) {
    // This one picture cannot be used. Take it out and say why, and the others carry on.
    items.value = items.value.filter((i) => i !== item)
    URL.revokeObjectURL(item.preview)
    message.value = error instanceof Error ? error.message : 'That picture could not be used.'
    return
  }
  await transfer(item)
}

const newItem = (file: File): Item =>
  reactive<Item>({
    key: crypto.randomUUID(),
    status: 'preparing',
    preview: URL.createObjectURL(file),
    progress: 0,
    photoId: null,
    photo: null,
    error: '',
  })

async function onChange(event: Event) {
  const target = event.target as HTMLInputElement
  const chosen = Array.from(target.files ?? [])
  target.value = ''
  message.value = ''
  if (chosen.length === 0) return
  const room = LIMITS.photosPerLocation - items.value.length
  if (room <= 0) {
    message.value = `You can add up to ${LIMITS.photosPerLocation} photos.`
    return
  }
  if (chosen.length > room)
    message.value = `You can add up to ${LIMITS.photosPerLocation} photos, so only the first ${room} were used.`
  await Promise.all(chosen.slice(0, room).map(add))
}

function remove(item: Item) {
  items.value = items.value.filter((i) => i !== item)
  URL.revokeObjectURL(item.preview)
}

const retry = (item: Item) => void transfer(item)
</script>

<template>
  <div class="flex flex-col gap-2">
    <ul v-if="items.length" class="grid grid-cols-3 gap-2" aria-label="Chosen photos">
      <li
        v-for="item in items"
        :key="item.key"
        data-testid="photo-preview"
        :data-status="item.status"
        class="relative aspect-square overflow-hidden rounded-lg border bg-muted"
      >
        <img
          :src="item.preview"
          alt="Chosen photo"
          class="size-full object-cover"
          :class="item.status === 'done' ? '' : 'opacity-60'"
        />
        <div
          v-if="item.status === 'uploading' || item.status === 'preparing'"
          role="progressbar"
          aria-label="Uploading photo"
          aria-valuemin="0"
          aria-valuemax="100"
          :aria-valuenow="item.progress"
          class="absolute inset-x-0 bottom-0 h-1.5 bg-border"
        >
          <div class="h-full bg-foreground" :style="{ width: `${item.progress}%` }" />
        </div>
        <div
          v-if="item.status === 'failed'"
          class="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-background/80 p-1 text-center text-xs"
        >
          <span>Upload failed</span>
          <button
            data-testid="photo-retry"
            type="button"
            class="touch-target flex items-center gap-1 rounded-full border px-2"
            @click="retry(item)"
          >
            <RotateCcw class="size-3" aria-hidden="true" /> Try again
          </button>
        </div>
        <button
          data-testid="photo-remove"
          type="button"
          aria-label="Remove photo"
          class="absolute top-1 right-1 flex size-7 items-center justify-center rounded-full bg-background/90 shadow"
          @click="remove(item)"
        >
          <X class="size-4" aria-hidden="true" />
        </button>
      </li>
    </ul>

    <label
      class="touch-target flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-3 text-sm"
      :class="full ? 'pointer-events-none opacity-50' : ''"
    >
      <ImagePlus class="size-4" aria-hidden="true" />
      <span>{{ full ? `${LIMITS.photosPerLocation} photos added` : 'Add photos' }}</span>
      <input
        ref="input"
        class="sr-only"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        :disabled="full"
        @change="onChange"
      />
    </label>
    <p v-if="message" role="alert" class="text-sm text-destructive">{{ message }}</p>
  </div>
</template>
