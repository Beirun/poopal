// The add-a-toilet flow as a state machine (US5; FR-040 to FR-044). The screens read this and call its
// functions, and none of them decide what is allowed. Every rule about "can this happen now" lives here.
//
//   idle -> pinning -> pinned -> form -> submitting -> idle (saved)
//                                   ^          |
//                                   +-- failed-+
//
// Cancelling from pinning, pinned, or the form goes back to idle and drops the pin. It cannot happen while
// the form is being sent, so a suggestion is never left half saved.
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { useAddFlowRequest } from '@/stores/add-flow-request'

export type AddFlowState = 'idle' | 'pinning' | 'pinned' | 'form' | 'submitting'
/** What the floating button shows: toilet-plus, an X, or a checkmark. */
export type AddFlowIcon = 'add' | 'cancel' | 'confirm'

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

  const active = computed(() => state.value !== 'idle')
  /** The search bar, the list button, the add button's neighbours, and the tab bar slide away while this is true. */
  const hidesFloatingUi = computed(() => active.value)
  const prompt = computed(() => (state.value === 'pinning' ? 'Tap the map to pin a location' : ''))
  const icon = computed<AddFlowIcon>(() => {
    if (state.value === 'pinned') return 'confirm'
    if (state.value === 'idle') return 'add'
    return 'cancel'
  })

  function start() {
    if (state.value !== 'idle') return
    pin.value = null
    state.value = 'pinning'
  }

  function placePin(next: Pin) {
    if ((state.value !== 'pinning' && state.value !== 'pinned') || !onGlobe(next)) return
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

  /** What tapping the floating button does, depending on where the flow is. */
  function press() {
    if (state.value === 'idle') start()
    else if (state.value === 'pinning') cancel()
    else if (state.value === 'pinned') confirmPin()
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
    icon,
    start,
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
