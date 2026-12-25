// @vitest-environment node
import { describe, expect, test, vi } from 'vitest'
import { parsePositionOverride, readBrowserPosition } from '../../src/lib/geolocation'
import { createNetworkMonitor } from '../../src/lib/network'

describe('position override', () => {
  test('reads ?pos=lat,lng from a URL query or a hash', () => {
    expect(parsePositionOverride('?pos=14.5995,120.9842')).toEqual({ lat: 14.5995, lng: 120.9842 })
    expect(parsePositionOverride('#/map?pos=-1.5,2')).toEqual({ lat: -1.5, lng: 2 })
  })

  test('ignores missing or malformed values', () => {
    expect(parsePositionOverride('')).toBeNull()
    expect(parsePositionOverride('?pos=abc')).toBeNull()
    expect(parsePositionOverride('?pos=95,10')).toBeNull()
    expect(parsePositionOverride('?pos=10,200')).toBeNull()
  })
})

describe('the browser position', () => {
  test('returns the coordinates, or null when it is denied or unavailable', async () => {
    const ok = {
      getCurrentPosition: (resolve: (p: GeolocationPosition) => void) =>
        resolve({ coords: { latitude: 1, longitude: 2 } } as GeolocationPosition),
    }
    expect(await readBrowserPosition(ok as unknown as Geolocation)).toEqual({ lat: 1, lng: 2 })
    const denied = {
      getCurrentPosition: (_ok: unknown, fail: (e: GeolocationPositionError) => void) =>
        fail({ code: 1 } as GeolocationPositionError),
    }
    expect(await readBrowserPosition(denied as unknown as Geolocation)).toBeNull()
    expect(await readBrowserPosition(undefined)).toBeNull()
  })
})

describe('the network monitor', () => {
  test('follows online and offline events and tells listeners', () => {
    const target = new EventTarget()
    const monitor = createNetworkMonitor({ target, initial: true })
    const seen: boolean[] = []
    const stop = monitor.subscribe((online) => seen.push(online))
    expect(monitor.isOnline()).toBe(true)
    target.dispatchEvent(new Event('offline'))
    expect(monitor.isOnline()).toBe(false)
    target.dispatchEvent(new Event('online'))
    expect(seen).toEqual([false, true])
    stop()
    target.dispatchEvent(new Event('offline'))
    expect(seen).toEqual([false, true])
    expect(vi.isMockFunction(monitor.isOnline)).toBe(false)
  })
})
