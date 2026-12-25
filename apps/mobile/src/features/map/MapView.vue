<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { toast } from 'vue-sonner'
import { preparePhoto, realUploadDeps, uploadPhoto } from '@/lib/photos'
import { RouterLink } from 'vue-router'
import { useSessionStore } from '@/features/auth/session'
import { getPosition } from '@/lib/geolocation'
import { locationsVersion } from '@/lib/locations-signal'
import LocationDetailsDrawer from './LocationDetailsDrawer.vue'
import { useChrome } from '@/stores/chrome'
import AddLocationButton from './AddLocationButton.vue'
import AddLocationForm from './AddLocationForm.vue'
import ListButton from './ListButton.vue'
import LocationsListDrawer from './LocationsListDrawer.vue'
import ReviewDialog from './ReviewDialog.vue'
import SearchBar from './SearchBar.vue'
import ToiletMap from './ToiletMap.vue'
import type { Bounds } from './map-data'
import { useAddFlow } from './add-flow'
import { explainSubmitError, fetchQuota, submitSuggestion } from './submit'
import { reviewMessage, useReview } from './review'
import { useLocationsList } from './use-list'
import { useSearch, type SearchResult } from './use-search'
import { useToiletDetails, useToilets } from './use-toilets'

const session = useSessionStore()
const toilets = useToilets()
const detail = useToiletDetails(() => session.user?.id ?? null)
const search = useSearch()
const flow = useAddFlow()
const list = useLocationsList()
const listOpen = ref(false)
const review = useReview()
const chrome = useChrome()
/** Shown when a signed-out user taps the add button (FR-027). */
const signInPrompt = ref(false)

// The form is open while the flow is on the form, or while it is being sent.
const formOpen = computed(() => flow.state === 'form' || flow.state === 'submitting')
const submitError = ref('')
/** Goes up for each new suggestion, so the form starts empty. */
const formKey = ref(0)
const uploadDeps = realUploadDeps()
const uploadOne = (photo: Parameters<typeof uploadPhoto>[0], report: (fraction: number) => void) =>
  uploadPhoto(photo, uploadDeps, report)

function closeForm(open: boolean) {
  // Closing while it is being sent is ignored. The suggestion is not left half done.
  if (!open && flow.state === 'form') flow.backToPin()
}

async function onSuggestionSubmit(value: Parameters<typeof submitSuggestion>[0]) {
  if (!flow.beginSubmit()) return
  submitError.value = ''
  try {
    const { message } = await submitSuggestion(value, session.isAdmin ? 'admin' : 'user')
    // A guess, so the add button is right at once. The server's own number follows.
    if (!session.isAdmin)
      session.applyQuota({
        pending: session.suggestions.pending + 1,
        limit: session.suggestions.limit,
      })
    flow.succeed()
    formKey.value += 1
    toast.success(message)
    void fetchQuota().then((quota) => quota && session.applyQuota(quota))
  } catch (error) {
    flow.fail()
    submitError.value = explainSubmitError(error)
    // The limit may have been reached from another device. Ask the server so the add button is right.
    void fetchQuota().then((quota) => quota && session.applyQuota(quota))
  }
}

// Central Manila until the device position is known, then the device position.
const center = ref({ lat: 14.5995, lng: 120.9842 })
const target = ref<{ lat: number; lng: number; zoom?: number } | null>(null)
const selectedId = ref<string | null>(null)
const drawerOpen = ref(false)

function openList() {
  listOpen.value = true
  void list.open()
}

function setListOpen(open: boolean) {
  listOpen.value = open
  if (!open) {
    review.close()
    list.close()
  }
}

function askReview(id: string, action: 'approve' | 'disapprove') {
  const item = list.items.value.find((i) => i.id === id)
  if (item) review.ask(item, action)
}

async function confirmReview() {
  const result = await review.proceed()
  if (!result) return
  if (result.kind === 'decided') list.applyDecision(result.details)
  else {
    // The list is out of date or the action cannot work. Say so, and read the list again.
    const message = reviewMessage(result)
    if (message) toast.error(message)
    if (result.kind === 'already_decided' || result.kind === 'gone') void list.refresh()
  }
}

// Signing out takes the admin's powers away, including a dialog that is open.
watch(
  () => session.isAdmin,
  (isAdmin) => {
    if (!isAdmin) review.close()
  },
)

// While a toilet is being added, the controls slide away and the tab bar goes with them (FR-040).
watch(
  () => flow.hidesFloatingUi,
  (hides) => {
    if (hides) {
      chrome.hideTabBar('add-flow')
      // Details and search results must not stay open over the pin.
      drawerOpen.value = false
      search.clear()
    } else {
      chrome.showTabBar('add-flow')
    }
  },
  { immediate: true },
)

// Leaving the Map tab ends the flow, so the tab bar can never be left hidden.
onBeforeUnmount(() => {
  review.close()
  list.close()
  flow.cancel()
  chrome.showTabBar('add-flow')
})

onMounted(async () => {
  // The Unpinned Location dialog may have asked for the flow to start (FR-022).
  flow.startFromRequest()
  const position = await getPosition()
  if (position) {
    center.value = position
    target.value = { ...position, zoom: 15 }
  }
})

const showEmpty = computed(
  () => toilets.loaded.value && !toilets.problem.value && toilets.points.value.length === 0,
)

function onMove(bounds: Bounds) {
  void toilets.load(bounds)
}

async function selectToilet(id: string) {
  selectedId.value = id
  drawerOpen.value = true
  await detail.open(id)
}

// A toilet was approved or decided: fetch the area again so the map is up to date.
watch(locationsVersion, () => void toilets.refresh())

watch(drawerOpen, (open) => {
  if (!open) {
    selectedId.value = null
    detail.close()
  }
})

function pick(result: SearchResult) {
  target.value = { lat: result.lat, lng: result.lng, zoom: 17 }
  search.clear()
  if (result.kind === 'toilet') void selectToilet(result.id)
}

async function onSubmit() {
  await search.submit()
  // A single result needs no choosing.
  if (search.results.value.length === 1) pick(search.results.value[0]!)
}
</script>

<template>
  <section class="fixed inset-0">
    <ToiletMap
      :pinning="flow.state === 'pinning' || flow.state === 'pinned'"
      :pin="flow.pin"
      :points="toilets.points.value"
      :center="center"
      :target="target"
      :selected-id="selectedId"
      @tap="flow.placePin"
      @select="selectToilet"
      @move="onMove"
    />

    <ListButton :hidden="flow.hidesFloatingUi" @open="openList" />
    <SearchBar v-model="search.query.value" :hidden="flow.hidesFloatingUi" @submit="onSubmit" />

    <ul
      v-if="search.results.value.length > 1"
      class="absolute inset-x-4 top-20 z-30 max-h-64 divide-y overflow-y-auto rounded-2xl border bg-background shadow-lg"
      aria-label="Search results"
    >
      <li v-for="result in search.results.value" :key="result.id">
        <button
          type="button"
          data-testid="search-result"
          class="touch-target w-full px-4 py-3 text-left text-sm"
          @click="pick(result)"
        >
          <span class="line-clamp-2">{{ result.label }}</span>
          <span class="text-xs text-muted-foreground">{{
            result.kind === 'toilet' ? 'Toilet' : 'Place'
          }}</span>
        </button>
      </li>
    </ul>
    <p
      v-else-if="search.empty.value"
      role="status"
      class="absolute inset-x-4 top-20 z-30 rounded-2xl border bg-background p-4 text-sm shadow-lg"
    >
      Nothing found. Try another name or address.
    </p>
    <p
      v-else-if="search.status.value === 'unavailable'"
      role="alert"
      class="absolute inset-x-4 top-20 z-30 rounded-2xl border bg-background p-4 text-sm shadow-lg"
    >
      Search isn't available right now.
    </p>

    <p
      v-if="showEmpty"
      role="status"
      class="absolute top-1/2 left-1/2 z-20 -translate-x-1/2 -translate-y-1/2 rounded-full border bg-background/90 px-4 py-2 text-sm shadow"
    >
      No toilets are saved nearby.
    </p>
    <div
      v-if="toilets.problem.value"
      role="alert"
      class="absolute inset-x-4 bottom-28 z-30 flex items-center justify-between gap-3 rounded-2xl border bg-background p-3 text-sm shadow-lg"
    >
      <span>Can't load toilets right now. You may be offline.</span>
      <button
        data-testid="retry"
        type="button"
        class="touch-target rounded-full border px-3"
        @click="toilets.retry()"
      >
        Try again
      </button>
    </div>

    <p
      v-if="flow.prompt"
      data-testid="pin-prompt"
      role="status"
      class="pointer-events-none absolute top-1/2 left-1/2 z-30 -translate-x-1/2 -translate-y-1/2 rounded-full border bg-background/95 px-5 py-3 text-center text-sm font-medium shadow-lg"
    >
      {{ flow.prompt }}
    </p>

    <AddLocationButton @sign-in-required="signInPrompt = true" />

    <div
      v-if="signInPrompt"
      data-testid="sign-in-prompt"
      role="alert"
      class="absolute inset-x-4 bottom-44 z-40 flex items-center justify-between gap-3 rounded-2xl border bg-background p-3 text-sm shadow-lg"
    >
      <span>Sign in to add a toilet.</span>
      <span class="flex gap-2">
        <RouterLink
          :to="{ path: '/sign-in', query: { redirect: '/map' } }"
          class="touch-target flex items-center rounded-full border px-3"
          >Sign in</RouterLink
        >
        <button
          type="button"
          class="touch-target rounded-full px-3 text-muted-foreground"
          @click="signInPrompt = false"
        >
          Not now
        </button>
      </span>
    </div>

    <AddLocationForm
      :open="formOpen"
      :pin="flow.pin"
      :submitting="flow.state === 'submitting'"
      :error="submitError"
      :prepare="preparePhoto"
      :upload="uploadOne"
      :reset-key="formKey"
      @update:open="closeForm"
      @submit="onSuggestionSubmit"
    />

    <LocationsListDrawer
      :open="listOpen"
      :items="list.items.value"
      :status="list.status.value"
      :has-more="list.hasMore.value"
      :more-failed="list.moreFailed.value"
      :selected-id="list.selectedId.value"
      :details="list.details.value"
      :details-problem="list.detailsProblem.value"
      :is-admin="session.isAdmin"
      :deciding="review.deciding.value ? review.target.value?.id : null"
      @update:open="setListOpen"
      @select="list.select"
      @back="list.back"
      @retry="list.open"
      @load-more="list.loadMore"
      @review="askReview"
    />

    <ReviewDialog
      v-if="review.target.value"
      :open="true"
      :action="review.target.value.action"
      :name="review.target.value.name"
      :busy="review.deciding.value"
      @cancel="review.cancel"
      @expire="review.cancel"
      @proceed="confirmReview"
    />

    <LocationDetailsDrawer
      v-model:open="drawerOpen"
      :details="detail.details.value"
      :problem="detail.problem.value"
      :local-entry="detail.localEntry.value"
      :is-admin="session.isAdmin"
    />
  </section>
</template>
