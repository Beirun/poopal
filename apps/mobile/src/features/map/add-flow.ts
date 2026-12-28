// The add-a-toilet flow as a state machine (US5; FR-040 to FR-044). The screens read this and call its
// functions, and none of them decide what is allowed. Every rule about "can this happen now" lives here.
//
//   idle -> pinning -> pinned -> form -> submitting -> idle (saved)
//
// The add button starts it and hides with the other controls. Back at the top left cancels, and Pin Location
// at the bottom center opens the form once there is a pin.
//                                   ^          |
//                                   +-- failed-+
//
// Cancelling from pinning, pinned, or the form goes back to idle and drops the pin. It cannot happen while
// the form is being sent, so a suggestion is never left half saved.
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { useAddFlowRequest } from '@/stores/add-flow-request'

export type AddFlowState = 'idle' | 'pinning' | 'pinned' | 'form' | 'submitting'

export interface Pin {
  lat: number
  lng: number
}

const onGlobe = (pin: Pin) =>
  Number.isFinite(pin.lat) &&
  Number.isFinite(pin.lng) &&
  Math.abs(pin.lat) <= 90 &&
  Math.abs(pin.lng) <= 180

export const useAddFlow = defineStore('add-flow', () => {
  const state = ref<AddFlowState>('idle')
  const pin = ref<Pin | null>(null)
  /** The user has touched the map during this flow, so the prompt has done its job (FR-040a). */
  const touched = ref(false)

  const active = computed(() => state.value !== 'idle')
  /** The search bar, the list button, the add button, and the tab bar slide away while this is true. */
  const hidesFloatingUi = computed(() => active.value)
  const prompt = computed(() =>
    state.value === 'pinning' && !touched.value ? 'Tap the map to pin a location' : '',
  )
  /** The Back button at the top left, which cancels (FR-042). */
  const offersBack = computed(() => active.value)
  /** The Pin Location button at the bottom center, once there is a pin (FR-041, FR-043). */
  const offersPinLocation = computed(() => state.value === 'pinned' && pin.value !== null)

  function start() {
    if (state.value !== 'idle') return
    pin.value = null
    touched.value = false
    state.value = 'pinning'
  }

  /** The user dragged, zoomed, or tapped the map: the prompt fades out for the rest of the flow. */
  function touchMap() {
    if (state.value === 'pinning' || state.value === 'pinned') touched.value = true
  }

  function placePin(next: Pin) {
    if ((state.value !== 'pinning' && state.value !== 'pinned') || !onGlobe(next)) return
    touched.value = true
    pin.value = { lat: next.lat, lng: next.lng }
    state.value = 'pinned'
  }

  function confirmPin() {
    if (state.value === 'pinned' && pin.value) state.value = 'form'
  }

  /** Closes the form and returns to the pin. The pin is kept. */
  function backToPin() {
    if (state.value === 'form') state.value = 'pinned'
  }

  /** Returns false when the form is not open, or is already being sent, so it cannot be sent twice. */
  function beginSubmit(): boolean {
    if (state.value !== 'form') return false
    state.value = 'submitting'
    return true
  }

  /** The suggestion was saved. The flow ends and the controls come back. */
  function succeed() {
    if (state.value !== 'submitting') return
    pin.value = null
    state.value = 'idle'
  }

  /** Sending failed. Back to the form with the pin kept, so the user can try again. */
  function fail() {
    if (state.value === 'submitting') state.value = 'form'
  }

  function cancel() {
    if (state.value === 'idle' || state.value === 'submitting') return
    pin.value = null
    state.value = 'idle'
  }

  /** What tapping the floating add button does. It is hidden while the flow runs, so it only starts it. */
  function press() {
    if (state.value === 'idle') start()
  }

  /** Starts the flow if the Unpinned Location dialog asked for it. The request is used once (FR-022). */
  function startFromRequest(): boolean {
    if (!useAddFlowRequest().consume()) return false
    start()
    return state.value === 'pinning'
  }

  return {
    state,
    pin,
    active,
    hidesFloatingUi,
    prompt,
    offersBack,
    offersPinLocation,
    start,
    touchMap,
    placePin,
    confirmPin,
    backToPin,
    beginSubmit,
    succeed,
    fail,
    cancel,
    press,
    startFromRequest,
  }
})
