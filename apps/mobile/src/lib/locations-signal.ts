import { ref } from 'vue'

/**
 * A counter that goes up whenever the server says the map data changed: a suggestion was approved or
 * decided. The open map watches it and fetches its area again, so a newly approved toilet appears
 * without a refresh (FR-052).
 */
export const locationsVersion = ref(0)

/**
 * The same idea for the locations list. It also goes up for a new suggestion, which changes the list
 * (a new Pending row) but not the map, since only approved toilets are drawn there.
 */
export const listVersion = ref(0)

/** A decision or an approval: both the map and the list are out of date. */
export const notifyLocationsChanged = () => {
  locationsVersion.value += 1
  listVersion.value += 1
}

/** Only the list is out of date. */
export const notifyListChanged = () => {
  listVersion.value += 1
}

/** For tests. */
export const resetLocationsSignal = () => {
  locationsVersion.value = 0
  listVersion.value = 0
}
