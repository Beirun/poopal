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

/** The parts of `@tauri-apps/plugin-geolocation` the app uses, so tests can pass a fake. */
export interface GeolocationPlugin {
  checkPermissions(): Promise<{ location: PermissionState | 'prompt-with-rationale' }>
  requestPermissions(
    kinds: ['location'],
  ): Promise<{ location: PermissionState | 'prompt-with-rationale' }>
  getCurrentPosition(options: {
    enableHighAccuracy: boolean
    timeout: number
    maximumAge: number
  }): Promise<{ coords: { latitude: number; longitude: number } }>
}

type PermissionState = 'granted' | 'denied' | 'prompt'

const loadPlugin = () =>
  import('@tauri-apps/plugin-geolocation') as unknown as Promise<GeolocationPlugin>

/** The phone's position through the Tauri geolocation plugin, or null when it is refused or unavailable. */
export async function readDevicePosition(
  load: () => Promise<GeolocationPlugin> = loadPlugin,
): Promise<Position | null> {
  try {
    const plugin = await load()
    let permissions = await plugin.checkPermissions()
    if (permissions.location === 'prompt' || permissions.location === 'prompt-with-rationale') {
      permissions = await plugin.requestPermissions(['location'])
    }
    if (permissions.location !== 'granted') return null
    // High accuracy, because a low-accuracy request on Android asks only for network location (Wi-Fi and cell
    // towers). Without a network fix it never answers, even when GPS has one. High accuracy still uses the
    // network when it is there, so it is not slower on a phone that has it. It is one reading, not tracking.
    const position = await plugin.getCurrentPosition({
      enableHighAccuracy: true,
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
