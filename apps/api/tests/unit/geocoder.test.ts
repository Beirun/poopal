// The geocoding provider's address and key are settings (T186), so production can use LocationIQ, which speaks
// the Nominatim API with a key, or a self-hosted Nominatim, without a code change (launch-decisions.md, 2).
import { describe, expect, test } from 'vitest'
import { createNominatimProvider } from '../../src/services/geocoder'

function recordingFetch(body: unknown) {
  const urls: string[] = []
  const headers: Record<string, string>[] = []
  const fetchImpl = (async (url: string, init?: RequestInit) => {
    urls.push(url)
    headers.push((init?.headers ?? {}) as Record<string, string>)
    return new Response(JSON.stringify(body), { status: 200 })
  }) as unknown as typeof fetch
  return { urls, headers, fetchImpl }
}

describe('the Nominatim-compatible provider', () => {
  test('defaults to the public Nominatim service, with no key', async () => {
    const f = recordingFetch([])
    await createNominatimProvider({ userAgent: 'Poopal/test', fetchImpl: f.fetchImpl }).search('x')
    expect(f.urls[0]).toMatch(/^https:\/\/nominatim\.openstreetmap\.org\/search\?/)
    expect(f.urls[0]).not.toMatch(/[?&]key=/)
  })

  test('sends the key on searches and reverse lookups when one is set', async () => {
    const f = recordingFetch({ display_name: 'Somewhere' })
    const provider = createNominatimProvider({
      baseUrl: 'https://us1.locationiq.com/v1',
      key: 'pk.test-key',
      userAgent: 'Poopal/test',
      fetchImpl: f.fetchImpl,
    })
    await provider.search('city mall')
    await provider.reverse(14.6, 120.98)
    expect(f.urls[0]).toMatch(/^https:\/\/us1\.locationiq\.com\/v1\/search\?/)
    expect(f.urls[1]).toMatch(/^https:\/\/us1\.locationiq\.com\/v1\/reverse\?/)
    for (const url of f.urls) expect(new URL(url).searchParams.get('key')).toBe('pk.test-key')
    for (const h of f.headers) expect(h['user-agent']).toBe('Poopal/test')
  })

  test('ignores a trailing slash on the address', async () => {
    const f = recordingFetch([])
    await createNominatimProvider({
      baseUrl: 'https://geo.example.test/',
      userAgent: 'Poopal/test',
      fetchImpl: f.fetchImpl,
    }).search('x')
    expect(f.urls[0]).toMatch(/^https:\/\/geo\.example\.test\/search\?/)
  })
})
