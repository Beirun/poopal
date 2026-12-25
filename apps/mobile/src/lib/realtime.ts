// Reads GET /v1/events with fetch (so the bearer header can be sent) and reconnects when the
// connection drops or goes quiet. See contracts/realtime-events.md.
import { LIMITS } from '@poopal/shared'
import type { FetchLike } from './api-client'
import type { TokenStorage } from './token-storage'

export interface RealtimeOptions {
  baseUrl: string
  tokenStorage: TokenStorage
  fetchImpl?: FetchLike
  /** Called for every real event. `ready` and `ping` only show the connection is alive. */
  onEvent: (type: string, data: unknown) => void
  /** Called after a connection that follows a lost one, so the app refetches what it shows. */
  onReconnect?: () => void
  watchdogMs?: number
  backoffMinMs?: number
  backoffMaxMs?: number
}

export function createRealtimeClient(options: RealtimeOptions) {
  const doFetch: FetchLike = options.fetchImpl ?? ((url, init) => fetch(url, init))
  const watchdogMs = options.watchdogMs ?? LIMITS.watchdogMs
  const backoffMin = options.backoffMinMs ?? LIMITS.reconnectBackoffMinMs
  const backoffMax = options.backoffMaxMs ?? LIMITS.reconnectBackoffMaxMs

  let running = false
  let current: AbortController | null = null
  let sleeper: { timer: ReturnType<typeof setTimeout>; wake: () => void } | null = null

  const sleep = (ms: number) =>
    new Promise<void>((resolve) => {
      sleeper = { timer: setTimeout(resolve, ms), wake: resolve }
    })

  async function connectOnce(state: { everConnected: boolean; attempt: number }) {
    const controller = new AbortController()
    current = controller
    let watchdog: ReturnType<typeof setTimeout> | undefined
    const kick = () => {
      clearTimeout(watchdog)
      watchdog = setTimeout(() => controller.abort(), watchdogMs)
    }
    try {
      const headers = new Headers()
      const token = await options.tokenStorage.get()
      if (token) headers.set('authorization', `Bearer ${token}`)
      const response = await doFetch(`${options.baseUrl}/v1/events`, {
        headers,
        signal: controller.signal,
      })
      if (!response.ok || !response.body)
        throw new Error(`Event stream answered ${response.status}`)

      const reader = response.body.getReader()
      controller.signal.addEventListener('abort', () => void reader.cancel().catch(() => {}))
      const decoder = new TextDecoder()
      let buffer = ''
      kick()
      for (;;) {
        const chunk = await reader.read()
        if (chunk.done) return
        kick()
        buffer += decoder.decode(chunk.value, { stream: true }).replaceAll('\r\n', '\n')
        let end: number
        while ((end = buffer.indexOf('\n\n')) >= 0) {
          const block = buffer.slice(0, end)
          buffer = buffer.slice(end + 2)
          const type = /^event: ?(.*)$/m.exec(block)?.[1]
          if (!type) continue
          if (type === 'ready') {
            state.attempt = 0
            if (state.everConnected) options.onReconnect?.()
            state.everConnected = true
          } else if (type !== 'ping') {
            const raw = /^data: ?(.*)$/m.exec(block)?.[1]
            options.onEvent(type, raw ? JSON.parse(raw) : null)
          }
        }
      }
    } catch {
      // Offline, refused, or aborted by the watchdog: the loop below waits and tries again.
    } finally {
      clearTimeout(watchdog)
    }
  }

  async function loop() {
    const state = { everConnected: false, attempt: 0 }
    while (running) {
      await connectOnce(state)
      if (!running) return
      const delay = Math.min(backoffMax, backoffMin * 2 ** state.attempt)
      state.attempt += 1
      await sleep(delay)
    }
  }

  return {
    start() {
      if (running) return
      running = true
      void loop()
    },
    stop() {
      running = false
      current?.abort()
      if (sleeper) {
        clearTimeout(sleeper.timer)
        sleeper.wake()
        sleeper = null
      }
    },
    /** Reconnects with the current token, for example after signing in or out. */
    restart() {
      this.stop()
      this.start()
    },
  }
}

export type RealtimeClient = ReturnType<typeof createRealtimeClient>
