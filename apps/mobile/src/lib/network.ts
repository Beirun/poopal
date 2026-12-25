export interface NetworkMonitor {
  isOnline(): boolean
  subscribe(listener: (online: boolean) => void): () => void
}

/** Follows the browser's online and offline events. A request failure is still the real test. */
export function createNetworkMonitor(options: {
  target: EventTarget
  initial: boolean
}): NetworkMonitor {
  let online = options.initial
  const listeners = new Set<(online: boolean) => void>()
  const update = (value: boolean) => () => {
    online = value
    for (const listener of listeners) listener(value)
  }
  options.target.addEventListener('online', update(true))
  options.target.addEventListener('offline', update(false))
  return {
    isOnline: () => online,
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}

let shared: NetworkMonitor | null = null

/** The app-wide monitor. */
export const network = (): NetworkMonitor =>
  (shared ??= createNetworkMonitor({ target: window, initial: navigator.onLine }))
