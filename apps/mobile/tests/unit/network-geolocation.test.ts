// @vitest-environment node
import { describe, expect, test, vi } from 'vitest'
import {
  parsePositionOverride,
  readBrowserPosition,
  readDevicePosition,
  type GeolocationPlugin,
} from '../../src/lib/geolocation'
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

describe('the device position on a phone', () => {
  const fakePlugin = (overrides: Partial<GeolocationPlugin> = {}) => {
    const calls: unknown[] = []
    const plugin: GeolocationPlugin = {
      checkPermissions: async () => ({ location: 'granted', coarseLocation: 'granted' }),
      requestPermissions: async () => ({ location: 'granted', coarseLocation: 'granted' }),
      getCurrentPosition: async (options) => {
        calls.push(options)
        return { coords: { latitude: 14.5995, longitude: 120.9842 } }
      },
      ...overrides,
    }
    return { plugin, calls }
  }

  // A low-accuracy request on Android asks only for network location (Wi-Fi and cell towers). A phone with GPS
  // but no network fix, and the emulator, then never get a position, so the app showed no nearby toilets.
  test('asks for a high-accuracy position, so GPS counts when there is no network fix', async () => {
    const { plugin, calls } = fakePlugin()
    expect(await readDevicePosition(async () => plugin)).toEqual({ lat: 14.5995, lng: 120.9842 })
    expect(calls).toEqual([expect.objectContaining({ enableHighAccuracy: true })])
  })

  test('asks for permission once when it has not been decided, and gives up when it is refused', async () => {
    const request = vi.fn(async () => ({
      location: 'denied' as const,
      coarseLocation: 'denied' as const,
    }))
    const { plugin, calls } = fakePlugin({
      checkPermissions: async () => ({ location: 'prompt', coarseLocation: 'prompt' }),
      requestPermissions: request,
    })
    expect(await readDevicePosition(async () => plugin)).toBeNull()
    expect(request).toHaveBeenCalledOnce()
    expect(calls).toEqual([])
  })

  test('returns null when the plugin fails or is missing', async () => {
    const { plugin } = fakePlugin({
      getCurrentPosition: async () => Promise.reject(new Error('Location unavailable.')),
    })
    expect(await readDevicePosition(async () => plugin)).toBeNull()
    expect(await readDevicePosition(async () => Promise.reject(new Error('no plugin')))).toBeNull()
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
