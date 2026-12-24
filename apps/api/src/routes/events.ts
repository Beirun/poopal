import { Hono } from 'hono'
import { streamSSE } from 'hono/streaming'
import { optionalUser, type OptionalAuthEnv } from '../auth/roles'
import type { Hub } from '../services/realtime'

/**
 * GET /v1/events. Sends `ready`, then the events this caller may see, plus a `ping` on an interval so
 * idle connections stay open. A signed-out caller only gets public events.
 */
export function eventsRoutes(options: { hub: Hub; pingIntervalMs: number }) {
  return new Hono<OptionalAuthEnv>().get('/', optionalUser, (c) => {
    const user = c.get('user')
    return streamSSE(c, async (stream) => {
      await options.hub.start()
      let closed = false
      // Writes go through one chain so events keep their order.
      let chain: Promise<unknown> = Promise.resolve()
      const write = (event: string, data: unknown) => {
        chain = chain
          .then(() => (closed ? undefined : stream.writeSSE({ event, data: JSON.stringify(data) })))
          .catch(() => {})
      }

      const unsubscribe = options.hub.subscribe({
        userId: user?.id,
        isAdmin: user?.role === 'admin',
        send: (message) => write(message.type, message.data),
      })
      stream.onAbort(() => {
        closed = true
        unsubscribe()
      })

      write('ready', { ok: true })
      try {
        while (!closed) {
          await stream.sleep(options.pingIntervalMs)
          if (!closed) write('ping', {})
        }
      } finally {
        closed = true
        unsubscribe()
      }
    })
  })
}
