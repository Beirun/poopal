// @vitest-environment node
// When the server says a toilet was approved or decided, the open map fetches its area again (T093).
import { describe, expect, test, vi } from 'vitest'
import { effectScope, nextTick, watch } from 'vue'
import { invalidateOnEvents } from '../../src/lib/query'
import {
  listVersion,
  locationsVersion,
  notifyLocationsChanged,
  resetLocationsSignal,
  voteCount,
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

describe('the list signal (T121; FR-052)', () => {
  test('a new suggestion refreshes the open list but not the map', () => {
    resetLocationsSignal()
    invalidateOnEvents(fakeClient()).onEvent('location.submitted')
    expect(listVersion.value).toBe(1)
    expect(locationsVersion.value).toBe(0)
  })

  test.each(['location.approved', 'location.decided'])(
    '%s refreshes the open list as well as the map',
    (type) => {
      resetLocationsSignal()
      invalidateOnEvents(fakeClient()).onEvent(type)
      expect(listVersion.value).toBe(1)
      expect(locationsVersion.value).toBe(1)
    },
  )

  test('entries, quota, and heartbeats leave the list alone', () => {
    resetLocationsSignal()
    const handlers = invalidateOnEvents(fakeClient())
    for (const type of ['quota.changed', 'entries.changed', 'ping']) handlers.onEvent(type)
    expect(listVersion.value).toBe(0)
  })

  test('reconnecting refreshes the list, since events may have been missed', () => {
    resetLocationsSignal()
    invalidateOnEvents(fakeClient()).onReconnect()
    expect(listVersion.value).toBe(1)
  })

  test('resetting puts it back to zero', () => {
    notifyLocationsChanged()
    resetLocationsSignal()
    expect(listVersion.value).toBe(0)
  })
})

describe('the vote signal (FR-052, SC-023)', () => {
  test('a vote event passes the new count on, and refreshes neither the list nor the map', () => {
    resetLocationsSignal()
    invalidateOnEvents(fakeClient()).onEvent('location.voted', {
      id: '00000000-0000-4000-8000-000000000001',
      voteCount: 3,
    })
    expect(voteCount.value).toEqual({ id: '00000000-0000-4000-8000-000000000001', voteCount: 3 })
    expect(listVersion.value).toBe(0)
    expect(locationsVersion.value).toBe(0)
  })

  test('a vote event with a broken payload is ignored', () => {
    resetLocationsSignal()
    const handlers = invalidateOnEvents(fakeClient())
    handlers.onEvent('location.voted', { id: 1 })
    handlers.onEvent('location.voted', undefined)
    expect(voteCount.value).toBeNull()
  })
})
