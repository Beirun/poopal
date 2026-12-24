import { defineStore } from 'pinia'
import { ref } from 'vue'

/**
 * A note from the Dashboard to the Map tab: "start the add flow" (FR-022), or "the user is at the
 * suggestion limit, so show why the add button is gray" (FR-038). Each is read once and cleared, so
 * returning to the map later does not repeat it.
 */
export const useAddFlowRequest = defineStore('add-flow-request', () => {
  const requested = ref(false)
  const limitBlocked = ref(false)

  const request = () => {
    requested.value = true
    limitBlocked.value = false
  }
  const block = () => {
    limitBlocked.value = true
    requested.value = false
  }
  const consume = () => {
    const was = requested.value
    requested.value = false
    return was
  }
  const consumeBlocked = () => {
    const was = limitBlocked.value
    limitBlocked.value = false
    return was
  }

  return { requested, limitBlocked, request, block, consume, consumeBlocked }
})
