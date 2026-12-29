<script setup lang="ts">
import { ArrowLeft } from '@lucide/vue'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { toast } from 'vue-sonner'
import { preparePhoto, realUploadDeps, uploadPhoto } from '@/lib/photos'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { useSessionStore } from '@/features/auth/session'
import { getPosition } from '@/lib/geolocation'
import { locationsVersion } from '@/lib/locations-signal'
import { nextPopstate, useBackCloses } from '@/lib/back-closes'
import LocationDetailsDrawer from './LocationDetailsDrawer.vue'
import { useChrome } from '@/stores/chrome'
import AddLocationButton from './AddLocationButton.vue'
import AddLocationForm from './AddLocationForm.vue'
import ListButton from './ListButton.vue'
import LocationsListDrawer from './LocationsListDrawer.vue'
import ReviewDialog from './ReviewDialog.vue'
import SearchBar from './SearchBar.vue'
import ToiletMap from './ToiletMap.vue'
import TimedBanner from '@/components/TimedBanner.vue'
import { STREET_ZOOM, type Bounds, type MapTarget } from './map-data'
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
/** Shown when a signed-out user taps the add button (FR-037). Each tap shows it afresh (FR-004b). */
const signInPrompt = ref(false)
const signInKey = ref(0)
function showSignInPrompt() {
  signInKey.value += 1
  signInPrompt.value = true
}

/** Shown each time loading the toilets fails, so a retry that fails again says so again (FR-004b). */
const toiletsBanner = ref(false)
const toiletsBannerKey = ref(0)
watch(toilets.failures, () => {
  toiletsBannerKey.value += 1
  toiletsBanner.value = true
})
// A load that works closes the banner straight away.
watch(toilets.problem, (problem) => {
  if (!problem) toiletsBanner.value = false
})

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
const target = ref<MapTarget | null>(null)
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

// The device's back button cancels the flow, like the Back button (FR-042). The form drawer adds its own step,
// so back from the form returns to the pin first.
useBackCloses(
  () => flow.active,
  () => {
    if (flow.state === 'submitting') return false
    flow.cancel()
  },
)

/**
 * The location View in Map is showing, while the list drawer is put away (FR-051a). `from` is set when it was
 * opened from another screen, Suggestion History, which coming back returns to (FR-052g).
 */
const viewing = ref<{ id: string; lat: number; lng: number; from?: string } | null>(null)
const route = useRoute()
const router = useRouter()
/** True once the drawer's own back step is gone and View in Map has taken its own. */
const viewStep = ref(false)
const controlsHidden = computed(() => flow.hidesFloatingUi || viewing.value !== null)

async function viewInMap(place: { id: string; lat: number; lng: number }) {
  viewing.value = { ...place }
  // The drawer closes, but the list keeps its rows, the open details, and where it was scrolled.
  listOpen.value = false
  drawerOpen.value = false
  target.value = { lat: place.lat, lng: place.lng, zoom: STREET_ZOOM }
  // The drawer takes its back step off a moment later. Only then does this view add its own.
  await nextPopstate()
  if (viewing.value?.id === place.id) viewStep.value = true
}

/** Brings the drawer back on the same details. `popped` says the back button already took the step. */
async function returnFromMap(popped = false) {
  if (!viewing.value) return
  // Opened from Suggestion History: going back in the history returns there, on the same details.
  if (viewing.value.from) {
    router.back()
    return
  }
  viewing.value = null
  if (!popped && viewStep.value) {
    viewStep.value = false
    await nextPopstate()
  }
  viewStep.value = false
  listOpen.value = true
}
useBackCloses(
  () => viewStep.value,
  () => void returnFromMap(true),
)

// A swipe up from the handle at the bottom brings the details back.
let handleFrom: number | null = null
const onHandleStart = (event: TouchEvent) => {
  handleFrom = event.touches[0]?.clientY ?? null
}
const onHandleMove = (event: TouchEvent) => {
  const y = event.touches[0]?.clientY
  if (handleFrom !== null && y !== undefined && handleFrom - y > 40) {
    handleFrom = null
    void returnFromMap()
  }
}

/** Toilets cannot be opened while View in Map is showing a location (FR-051a). */
function onToiletTap(id: string) {
  if (!viewing.value) void selectToilet(id)
}

watch(viewing, (now) => {
  if (now) chrome.hideTabBar('view-in-map')
  else chrome.showTabBar('view-in-map')
})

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
  viewing.value = null
  chrome.showTabBar('view-in-map')
  review.close()
  list.close()
  flow.cancel()
  chrome.showTabBar('add-flow')
})

/** Suggestion History asked for a pin with `?view=<id>&lat=..&lng=..&from=suggestions` (FR-052g). */
function viewFromRoute(): boolean {
  // Some screens and tests show the map with no router, so there is no query to read.
  const { view, lat, lng, from } = route?.query ?? {}
  const place = { lat: Number(lat), lng: Number(lng) }
  if (typeof view !== 'string' || !Number.isFinite(place.lat) || !Number.isFinite(place.lng))
    return false
  viewing.value = { id: view, ...place, from: typeof from === 'string' ? from : 'elsewhere' }
  center.value = place
  target.value = { ...place, zoom: STREET_ZOOM }
  return true
}

onMounted(async () => {
  if (viewFromRoute()) return
  // The Unpinned Location dialog may have asked for the flow to start (FR-022).
  flow.startFromRequest()
  const position = await getPosition()
  if (position) {
    center.value = position
    target.value = { ...position, zoom: 15 }
  }
})

function onMove(bounds: Bounds) {
  void toilets.load(bounds)
}

/** Resolves once the details drawer has finished closing and left the page, or after a short limit. */
function drawerGone(): Promise<void> {
  const started = performance.now()
  return new Promise((resolve) => {
    const check = () => {
      const gone = !document.querySelector('[data-testid="details-drawer"]')
      if (gone || performance.now() - started > 700) resolve()
      else requestAnimationFrame(check)
    }
    requestAnimationFrame(check)
  })
}

let selection = 0

/**
 * Opens a toilet's details and glides the map so the toilet sits in the middle of the map above the drawer
 * (FR-033). With another toilet's drawer open, that drawer closes first and the new one opens after (FR-033b).
 */
async function selectToilet(id: string, at?: { lat: number; lng: number; zoom?: number }) {
  const mine = ++selection
  const point = at ?? toilets.points.value.find((p) => p.id === id)
  if (point)
    target.value = {
      lat: point.lat,
      lng: point.lng,
      aboveDrawer: true,
      ...(at?.zoom === undefined ? { keepZoom: true } : { zoom: at.zoom }),
    }
  if (drawerOpen.value && selectedId.value !== id) {
    drawerOpen.value = false
    await drawerGone()
    // Another toilet was tapped while this one's drawer was closing. The newer tap wins.
    if (mine !== selection) return
  }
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
  search.clear()
  if (result.kind === 'toilet') {
    // A toilet is shown at street level, above its drawer (FR-033, FR-036).
    void selectToilet(result.id, { lat: result.lat, lng: result.lng, zoom: STREET_ZOOM })
    return
  }
  // An area such as a city is fitted on screen; a point is shown at street level (FR-036).
  target.value = result.bounds
    ? { lat: result.lat, lng: result.lng, bounds: result.bounds }
    : { lat: result.lat, lng: result.lng, zoom: STREET_ZOOM }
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
      :pin="flow.pin ?? viewing"
      :points="toilets.points.value"
      :center="center"
      :target="target"
      :selected-id="selectedId"
      @tap="flow.placePin"
      @select="onToiletTap"
      @interact="flow.touchMap()"
      @move="onMove"
    />

    <ListButton :hidden="controlsHidden" @open="openList" />
    <SearchBar v-model="search.query.value" :hidden="controlsHidden" @submit="onSubmit" />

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

    <!-- Fades out the first time the user touches the map during the flow (FR-040a). -->
    <Transition name="pin-prompt">
      <p
        v-if="flow.prompt"
        data-testid="pin-prompt"
        role="status"
        class="pointer-events-none absolute top-1/2 left-1/2 z-30 -translate-x-1/2 -translate-y-1/2 rounded-full border bg-background/95 px-5 py-3 text-center text-sm font-medium shadow-lg"
      >
        {{ flow.prompt }}
      </p>
    </Transition>

    <!-- While pinning: Back at the top left cancels (FR-042), and Pin Location slides up at the bottom center
         once there is a pin (FR-041, FR-043). -->
    <button
      v-if="flow.offersBack"
      type="button"
      data-testid="add-back"
      aria-label="Back"
      class="touch-target fixed top-[calc(1rem+var(--safe-top))] left-4 z-40 flex size-12 items-center justify-center rounded-full border bg-background text-foreground shadow-lg"
      @click="flow.cancel()"
    >
      <ArrowLeft class="size-5" aria-hidden="true" />
    </button>
    <Transition name="pin-location">
      <div
        v-if="flow.offersPinLocation"
        data-testid="pin-location-bar"
        class="pointer-events-none fixed inset-x-4 bottom-[calc(1.5rem+var(--safe-bottom))] z-40 flex justify-center"
      >
        <button
          type="button"
          data-testid="pin-location"
          class="touch-target pointer-events-auto h-12 w-full rounded-full bg-primary px-6 text-sm font-medium text-primary-foreground shadow-lg"
          @click="flow.confirmPin()"
        >
          Pin Location
        </button>
      </div>
    </Transition>

    <AddLocationButton :hidden="viewing !== null" @sign-in-required="showSignInPrompt" />

    <!-- View in Map: the list drawer is put away and the map shows the location's pin. Back at the top left,
         the device's back button, or a swipe up from the handle at the bottom brings the details back
         (FR-051a, FR-051b). -->
    <template v-if="viewing">
      <button
        type="button"
        data-testid="view-back"
        aria-label="Back to the details"
        class="touch-target fixed top-[calc(1rem+var(--safe-top))] left-4 z-40 flex size-12 items-center justify-center rounded-full border bg-background text-foreground shadow-lg"
        @click="returnFromMap()"
      >
        <ArrowLeft class="size-5" aria-hidden="true" />
      </button>
      <button
        type="button"
        data-testid="view-handle"
        aria-label="Show the details again"
        class="fixed inset-x-0 bottom-0 z-40 flex h-12 items-start justify-center rounded-t-xl border-t bg-popover pt-3 pb-safe"
        @click="returnFromMap()"
        @touchstart.passive="onHandleStart"
        @touchmove.passive="onHandleMove"
      >
        <span class="h-1 w-[100px] rounded-full bg-muted" aria-hidden="true" />
      </button>
    </template>

    <!-- Banners float at the top, below the search bar, and close by themselves (FR-004a, FR-004b). -->
    <div
      class="pointer-events-none absolute inset-x-4 top-[calc(5rem+var(--safe-top))] z-40 flex flex-col gap-2 *:pointer-events-auto"
    >
      <TimedBanner
        data-testid="sign-in-prompt"
        :open="signInPrompt"
        :show-key="signInKey"
        @close="signInPrompt = false"
      >
        Sign in to add a toilet.
        <template #actions>
          <RouterLink
            :to="{ path: '/sign-in', query: { redirect: '/map' } }"
            class="touch-target flex items-center rounded-full border px-3"
            >Sign in</RouterLink
          >
        </template>
      </TimedBanner>
      <TimedBanner
        data-testid="toilets-banner"
        :open="toiletsBanner"
        :show-key="toiletsBannerKey"
        @close="toiletsBanner = false"
      >
        Can't load toilets right now. You may be offline.
        <template #actions>
          <button
            data-testid="retry"
            type="button"
            class="touch-target rounded-full border px-3"
            @click="toilets.retry()"
          >
            Try again
          </button>
        </template>
      </TimedBanner>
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
      :signed-in="session.isSignedIn"
      :vote-error="list.voteError.value"
      @update:open="setListOpen"
      @select="list.select"
      @back="list.back"
      @retry="list.open"
      @load-more="list.loadMore"
      @review="askReview"
      @view-in-map="viewInMap"
      @vote="list.vote"
      @dismiss-vote-error="list.dismissVoteError"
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

<style scoped>
.pin-prompt-leave-active {
  transition: opacity 200ms ease-out;
}
.pin-prompt-leave-to {
  opacity: 0;
}
/* Pin Location slides up from the bottom (FR-041, FR-004). */
.pin-location-enter-active {
  animation: pin-location-in 250ms cubic-bezier(0.32, 0.72, 0, 1);
}
.pin-location-leave-active {
  animation: pin-location-in 200ms ease-in reverse;
}
@keyframes pin-location-in {
  from {
    transform: translateY(calc(100% + 2rem));
    opacity: 0;
  }
  to {
    transform: none;
    opacity: 1;
  }
}
</style>
