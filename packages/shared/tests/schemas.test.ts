import { describe, expect, test } from 'vitest'
import { LIMITS, NewEntrySchema, NewLocationSchema } from '../src/index'

const uuid = '7b1c1f0e-5a2d-4c1e-9a7e-3f0c2d9b8a11'

describe('limits', () => {
  test('match the spec and the data model', () => {
    expect(LIMITS.suggestionPending).toBe(5)
    expect(LIMITS.photosPerLocation).toBe(5)
    expect(LIMITS.photoMaxBytes).toBe(5 * 1024 * 1024)
    expect(LIMITS.nearbyLimit).toBe(10)
    expect(LIMITS.pingIntervalMs).toBe(25_000)
    expect(LIMITS.watchdogMs).toBe(60_000)
    expect(LIMITS.entryFutureSkewMs).toBe(5 * 60_000)
  })
})

describe('NewLocationSchema (data-model.md toilet_location.*)', () => {
  const base = { lat: 14.6, lng: 121 }

  test('only the pin is required, and hasBidet defaults to false', () => {
    const parsed = NewLocationSchema.parse(base)
    expect(parsed.hasBidet).toBe(false)
    expect(parsed.photoIds).toEqual([])
  })

  test('geom: latitude and longitude stay on the globe', () => {
    expect(NewLocationSchema.safeParse({ lat: 90.1, lng: 0 }).success).toBe(false)
    expect(NewLocationSchema.safeParse({ lat: -90.1, lng: 0 }).success).toBe(false)
    expect(NewLocationSchema.safeParse({ lat: 0, lng: 180.1 }).success).toBe(false)
    expect(NewLocationSchema.safeParse({ lat: 0, lng: -180.1 }).success).toBe(false)
    expect(NewLocationSchema.safeParse({ lat: 90, lng: 180 }).success).toBe(true)
  })

  test('floor_number: whole number from -10 to 200, or null', () => {
    for (const ok of [-10, 0, 200, null]) {
      expect(NewLocationSchema.safeParse({ ...base, floorNumber: ok }).success).toBe(true)
    }
    for (const bad of [-11, 201, 1.5]) {
      expect(NewLocationSchema.safeParse({ ...base, floorNumber: bad }).success).toBe(false)
    }
  })

  test('nearby: at most 200 characters', () => {
    expect(NewLocationSchema.safeParse({ ...base, nearby: 'x'.repeat(200) }).success).toBe(true)
    expect(NewLocationSchema.safeParse({ ...base, nearby: 'x'.repeat(201) }).success).toBe(false)
  })

  test('other_details: at most 1000 characters', () => {
    expect(NewLocationSchema.safeParse({ ...base, otherDetails: 'x'.repeat(1000) }).success).toBe(
      true,
    )
    expect(NewLocationSchema.safeParse({ ...base, otherDetails: 'x'.repeat(1001) }).success).toBe(
      false,
    )
  })

  test('photoIds: up to 5 uuids', () => {
    const five = Array.from({ length: 5 }, () => uuid)
    expect(NewLocationSchema.safeParse({ ...base, photoIds: five }).success).toBe(true)
    expect(NewLocationSchema.safeParse({ ...base, photoIds: [...five, uuid] }).success).toBe(false)
    expect(NewLocationSchema.safeParse({ ...base, photoIds: ['nope'] }).success).toBe(false)
  })
})

describe('NewEntrySchema (data-model.md poop_entry.place_kind, poop_entry.location_id)', () => {
  const loggedAt = '2026-12-24T10:00:00.000Z'

  test('home and unpinned carry no location', () => {
    expect(NewEntrySchema.safeParse({ loggedAt, placeKind: 'home' }).success).toBe(true)
    expect(
      NewEntrySchema.safeParse({ loggedAt, placeKind: 'unpinned', locationId: null }).success,
    ).toBe(true)
    expect(
      NewEntrySchema.safeParse({ loggedAt, placeKind: 'home', locationId: uuid }).success,
    ).toBe(false)
    expect(
      NewEntrySchema.safeParse({ loggedAt, placeKind: 'unpinned', locationId: uuid }).success,
    ).toBe(false)
  })

  test('a pinned location needs its id, and only then', () => {
    expect(
      NewEntrySchema.safeParse({ loggedAt, placeKind: 'location', locationId: uuid }).success,
    ).toBe(true)
    expect(NewEntrySchema.safeParse({ loggedAt, placeKind: 'location' }).success).toBe(false)
    expect(
      NewEntrySchema.safeParse({ loggedAt, placeKind: 'location', locationId: null }).success,
    ).toBe(false)
  })

  test('rejects unknown place kinds and bad timestamps', () => {
    expect(NewEntrySchema.safeParse({ loggedAt, placeKind: 'office' }).success).toBe(false)
    expect(NewEntrySchema.safeParse({ loggedAt: 'yesterday', placeKind: 'home' }).success).toBe(
      false,
    )
  })
})
