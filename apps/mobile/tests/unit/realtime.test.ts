// @vitest-environment node
// The event stream reader (contracts/realtime-events.md, "Connection").
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { invalidationsFor } from '../../src/lib/query'
import { createRealtimeClient } from '../../src/lib/realtime'
import { createMemoryTokenStorage } from '../../src/lib/token-storage'

/** A fake event stream the test can push text into. */
function fakeStream() {
  const encoder = new TextEncoder()
  let controller!: ReadableStreamDefaultController<Uint8Array>
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      controller = c
    },
  })
  return {
    response: new Response(body, { status: 200, headers: { 'content-type': 'text/event-stream' } }),
    push: (text: string) => controller.enqueue(encoder.encode(text)),
  }
}

const event = (type: string, data: unknown = {}) =>
  `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`
const flush = () => vi.advanceTimersByTimeAsync(0)

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

function setup(responses: (() => Response | Promise<Response>)[]) {
  const calls: { url: string; headers: Headers; signal?: AbortSignal | null }[] = []
  let index = 0
  const fetchImpl = vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url, headers: new Headers(init?.headers), signal: init?.signal })
    const next = responses[Math.min(index++, responses.length - 1)]!
    return next()
  })
  const onEvent = vi.fn()
  const onReconnect = vi.fn()
  const tokens = createMemoryTokenStorage()
  const client = createRealtimeClient({
    baseUrl: 'http://api.test',
    tokenStorage: tokens,
    fetchImpl,
    onEvent,
    onReconnect,
  })
  return { client, calls, fetchImpl, onEvent, onReconnect, tokens }
}

describe('reading the stream', () => {
  test('passes parsed events on, even when a message is split across reads', async () => {
    const stream = fakeStream()
    const { client, onEvent } = setup([() => stream.response])
    client.start()
    await flush()
    stream.push(event('ready', { ok: true }))
    stream.push('event: quota.changed\ndata: {"pend')
    stream.push('ing":2,"limit":5}\n\n')
    await flush()
    expect(onEvent).toHaveBeenCalledWith('quota.changed', { pending: 2, limit: 5 })
    client.stop()
  })

  test('ignores ping and ready, which only show the connection is alive', async () => {
    const stream = fakeStream()
    const { client, onEvent } = setup([() => stream.response])
    client.start()
    await flush()
    stream.push(event('ready') + event('ping'))
    await flush()
    expect(onEvent).not.toHaveBeenCalled()
    client.stop()
  })

  test('sends the bearer token when signed in and none when signed out', async () => {
    const first = fakeStream()
    const { client, calls, tokens } = setup([() => first.response])
    client.start()
    await flush()
    expect(calls[0]?.url).toBe('http://api.test/v1/events')
    expect(calls[0]?.headers.get('authorization')).toBeNull()
    client.stop()

    await tokens.set('abc')
    const second = fakeStream()
    const again = setup([() => second.response])
    await again.tokens.set('abc')
    again.client.start()
    await flush()
    expect(again.calls[0]?.headers.get('authorization')).toBe('Bearer abc')
    again.client.stop()
  })
})

describe('staying connected', () => {
  test('pings keep the connection open for as long as they arrive', async () => {
    const stream = fakeStream()
    const { client, fetchImpl } = setup([() => stream.response])
    client.start()
    await flush()
    for (let i = 0; i < 10; i++) {
      stream.push(event('ping'))
      await vi.advanceTimersByTimeAsync(25_000)
    }
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    client.stop()
  })

  test('60 seconds of silence closes the connection and opens a new one', async () => {
    const first = fakeStream()
    const second = fakeStream()
    const { client, fetchImpl, calls, onReconnect } = setup([
      () => first.response,
      () => second.response,
    ])
    client.start()
    await flush()
    first.push(event('ready'))
    await vi.advanceTimersByTimeAsync(59_000)
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(2_000)
    expect(calls[0]?.signal?.aborted).toBe(true)
    await vi.advanceTimersByTimeAsync(1_000)
    expect(fetchImpl).toHaveBeenCalledTimes(2)
    second.push(event('ready'))
    await flush()
    expect(onReconnect).toHaveBeenCalledTimes(1)
    client.stop()
  })

  test('the first connection is not a reconnect', async () => {
    const stream = fakeStream()
    const { client, onReconnect } = setup([() => stream.response])
    client.start()
    await flush()
    stream.push(event('ready'))
    await flush()
    expect(onReconnect).not.toHaveBeenCalled()
    client.stop()
  })

  test('failed attempts back off from 1 second, doubling up to 30 seconds', async () => {
    const attempts: number[] = []
    const { client, fetchImpl } = setup([
      () => {
        attempts.push(Date.now())
        throw new TypeError('offline')
      },
    ])
    client.start()
    await flush()
    await vi.advanceTimersByTimeAsync(200_000)
    const gaps = attempts.slice(1).map((time, i) => time - attempts[i]!)
    expect(gaps.slice(0, 6)).toEqual([1000, 2000, 4000, 8000, 16000, 30000])
    expect(Math.max(...gaps)).toBe(30000)
    expect(fetchImpl.mock.calls.length).toBeGreaterThan(6)
    client.stop()
  })

  test('a good connection resets the backoff', async () => {
    const good = fakeStream()
    let n = 0
    const times: number[] = []
    const { client } = setup([
      () => {
        times.push(Date.now())
        n++
        if (n <= 3) throw new TypeError('offline')
        return good.response
      },
    ])
    client.start()
    await flush()
    await vi.advanceTimersByTimeAsync(1000 + 2000 + 4000)
    good.push(event('ready'))
    await flush()
    // Lose the connection through silence, then expect the next retry after 1 second again.
    await vi.advanceTimersByTimeAsync(60_000)
    const lostAt = Date.now()
    await vi.advanceTimersByTimeAsync(1_000)
    expect(times.at(-1)! - lostAt).toBeLessThanOrEqual(1_000)
    client.stop()
  })

  test('stop closes the stream and does not reconnect', async () => {
    const stream = fakeStream()
    const { client, fetchImpl, calls } = setup([() => stream.response])
    client.start()
    await flush()
    client.stop()
    expect(calls[0]?.signal?.aborted).toBe(true)
    await vi.advanceTimersByTimeAsync(120_000)
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })
})

describe('what each event refreshes', () => {
  test('maps events to the data that must be refetched', () => {
    expect(invalidationsFor('location.approved')).toContainEqual(['locations'])
    expect(invalidationsFor('location.submitted')).toContainEqual(['locations', 'list'])
    expect(invalidationsFor('location.decided')).toContainEqual(['locations', 'list'])
    expect(invalidationsFor('quota.changed')).toContainEqual(['me'])
    expect(invalidationsFor('entries.changed')).toEqual([])
    expect(invalidationsFor('something.else')).toEqual([])
  })
})
