import { ref } from 'vue'

/**
 * A counter that goes up whenever the server says the map data changed: a suggestion was approved or
 * decided. The open map watches it and fetches its area again, so a newly approved toilet appears
 * without a refresh (FR-052).
 */
export const locationsVersion = ref(0)

export const notifyLocationsChanged = () => {
  locationsVersion.value += 1
}

/** For tests. */
export const resetLocationsSignal = () => {
  locationsVersion.value = 0
}
