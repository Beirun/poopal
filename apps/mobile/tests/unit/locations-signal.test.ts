// @vitest-environment node
// When the server says a toilet was approved or decided, the open map fetches its area again (T093).
import { describe, expect, test, vi } from 'vitest'
import { effectScope, nextTick, watch } from 'vue'
import { invalidateOnEvents } from '../../src/lib/query'
import {
  locationsVersion,
  notifyLocationsChanged,
  resetLocationsSignal,
} from '../../src/lib/locations-signal'

const fakeClient = () => ({ invalidateQueries: vi.fn(async () => undefined) }) as never

describe('the locations signal', () => {
  test('counts up each time it is raised, so watchers notice', async () => {
    resetLocationsSignal()
    const seen: number[] = []
    const scope = effectScope()
    scope.run(() => watch(locationsVersion, (v) => seen.push(v)))
    notifyLocationsChanged()
    await nextTick()
    notifyLocationsChanged()
    await nextTick()
    expect(seen).toEqual([1, 2])
    scope.stop()
  })
})

describe('events that raise it', () => {
  test.each(['location.approved', 'location.decided'])('%s refreshes the map data', (type) => {
    resetLocationsSignal()
    const handlers = invalidateOnEvents(fakeClient())
    handlers.onEvent(type)
    expect(locationsVersion.value).toBe(1)
  })

  test('events about suggestions only, entries, and quota do not', () => {
    resetLocationsSignal()
    const handlers = invalidateOnEvents(fakeClient())
    for (const type of ['location.submitted', 'quota.changed', 'entries.changed', 'ping'])
      handlers.onEvent(type)
    expect(locationsVersion.value).toBe(0)
  })

  test('reconnecting refreshes the map data too, since events may have been missed', () => {
    resetLocationsSignal()
    invalidateOnEvents(fakeClient()).onReconnect()
    expect(locationsVersion.value).toBe(1)
  })
})
