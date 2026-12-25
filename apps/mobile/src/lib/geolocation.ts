import { isTauri } from './platform'

export interface Position {
  lat: number
  lng: number
}

/** `?pos=lat,lng` sets a fake position for the browser build and the end-to-end tests. */
export function parsePositionOverride(search: string): Position | null {
  const match = /[?&]pos=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/.exec(search)
  if (!match) return null
  const lat = Number(match[1])
  const lng = Number(match[2])
  return lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180 ? { lat, lng } : null
}

/** The browser's position, or null when it is denied, unavailable, or too slow. */
export function readBrowserPosition(
  geolocation: Geolocation | undefined,
): Promise<Position | null> {
  if (!geolocation) return Promise.resolve(null)
  return new Promise((resolve) => {
    geolocation.getCurrentPosition(
      (position) => resolve({ lat: position.coords.latitude, lng: position.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 60_000 },
    )
  })
}

async function readDevicePosition(): Promise<Position | null> {
  try {
    const plugin = await import('@tauri-apps/plugin-geolocation')
    let permissions = await plugin.checkPermissions()
    if (permissions.location === 'prompt' || permissions.location === 'prompt-with-rationale') {
      permissions = await plugin.requestPermissions(['location'])
    }
    if (permissions.location !== 'granted') return null
    const position = await plugin.getCurrentPosition({
      enableHighAccuracy: false,
      timeout: 10_000,
      maximumAge: 60_000,
    })
    return { lat: position.coords.latitude, lng: position.coords.longitude }
  } catch {
    // The plugin only exists on mobile. A desktop window falls back to the browser API.
    return null
  }
}

/** The device position, or null. The position is used for the nearest-toilets query and is not stored. */
export async function getPosition(): Promise<Position | null> {
  const override = parsePositionOverride(
    typeof window === 'undefined' ? '' : window.location.search + window.location.hash,
  )
  if (override) return override
  if (isTauri()) {
    const device = await readDevicePosition()
    if (device) return device
  }
  return readBrowserPosition(typeof navigator === 'undefined' ? undefined : navigator.geolocation)
}
