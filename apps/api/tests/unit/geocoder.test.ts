// The geocoding provider's address and key are settings (T186), so production can use LocationIQ, which speaks
// the Nominatim API with a key, or a self-hosted Nominatim, without a code change (launch-decisions.md, 2).
import { describe, expect, test } from 'vitest'
import { createNominatimProvider } from '../../src/services/geocoder'

/** Answers like the service: a list for searches, one place for reverse lookups. */
function recordingFetch(place: unknown = { display_name: 'Somewhere' }) {
  const urls: string[] = []
  const headers: Record<string, string>[] = []
  const fetchImpl = (async (url: string, init?: RequestInit) => {
    urls.push(url)
    headers.push((init?.headers ?? {}) as Record<string, string>)
    const body = new URL(url).pathname.endsWith('/reverse') ? place : []
    return new Response(JSON.stringify(body), { status: 200 })
  }) as unknown as typeof fetch
  return { urls, headers, fetchImpl }
}

describe('the Nominatim-compatible provider', () => {
  test('defaults to the public Nominatim service, with no key', async () => {
    const f = recordingFetch()
    await createNominatimProvider({ userAgent: 'Poopal/test', fetchImpl: f.fetchImpl }).search('x')
    expect(f.urls[0]).toMatch(/^https:\/\/nominatim\.openstreetmap\.org\/search\?/)
    expect(f.urls[0]).not.toMatch(/[?&]key=/)
  })

  test('sends the key on searches and reverse lookups when one is set', async () => {
    const f = recordingFetch()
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
    const f = recordingFetch()
    await createNominatimProvider({
      baseUrl: 'https://geo.example.test/',
      userAgent: 'Poopal/test',
      fetchImpl: f.fetchImpl,
    }).search('x')
    expect(f.urls[0]).toMatch(/^https:\/\/geo\.example\.test\/search\?/)
  })

  // Searching a city such as Cebu should show the whole city, not a close-up (FR-036, T193). The provider's
  // bounding box is [south, north, west, east], as strings.
  test('passes on the area a place covers, when the service gives one', async () => {
    const fetchImpl = (async () =>
      new Response(
        JSON.stringify([
          {
            display_name: 'Cebu City, Cebu, Philippines',
            lat: '10.3',
            lon: '123.9',
            boundingbox: ['10.25', '10.5', '123.75', '123.95'],
          },
          { display_name: 'Somewhere without an area', lat: '1', lon: '2' },
        ]),
        { status: 200 },
      )) as unknown as typeof fetch
    const places = await createNominatimProvider({ userAgent: 'Poopal/test', fetchImpl }).search(
      'cebu',
    )
    expect(places[0]).toEqual({
      name: 'Cebu City, Cebu, Philippines',
      lat: 10.3,
      lng: 123.9,
      bounds: { south: 10.25, north: 10.5, west: 123.75, east: 123.95 },
    })
    expect(places[1]).toEqual({ name: 'Somewhere without an area', lat: 1, lng: 2 })
  })
})
