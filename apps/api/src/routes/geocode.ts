import { createRoute, z, type RouteHandler } from '@hono/zod-openapi'
import { MapPointSchema } from '@poopal/shared'
import { db } from '../db/client'
import type { OptionalAuthEnv } from '../auth/roles'
import { AppError } from '../lib/errors'
import { logger } from '../lib/logger'
import type { Geocoder } from '../services/geocoder'
import { searchApproved } from '../services/locations'

const BoundsSchema = z.object({
  south: z.number(),
  west: z.number(),
  north: z.number(),
  east: z.number(),
})
// `bounds` is the area the place covers, so the map can fit a city on screen instead of zooming in (FR-036).
const PlaceSchema = z.object({
  name: z.string(),
  lat: z.number(),
  lng: z.number(),
  bounds: BoundsSchema.optional(),
})

/** GET /v1/geocode: the search bar. Public. The app calls it when the user submits (FR-036). */
export const geocodeRoute = createRoute({
  method: 'get',
  path: '/v1/geocode',
  request: { query: z.object({ q: z.string().trim().min(2).max(200) }) },
  responses: {
    200: {
      description: 'Places by name or address, and saved toilets by their text',
      content: {
        'application/json': {
          schema: z.object({ places: z.array(PlaceSchema), locations: z.array(MapPointSchema) }),
        },
      },
    },
  },
})

export const geocodeHandler =
  (geocoder: Geocoder): RouteHandler<typeof geocodeRoute, OptionalAuthEnv> =>
  async (c) => {
    const { q } = c.req.valid('query')
    const [places, locations] = await Promise.allSettled([
      geocoder.search(q),
      searchApproved(db, q, 10),
    ])
    if (locations.status === 'rejected') throw locations.reason
    if (places.status === 'rejected') {
      logger.warn({ err: places.reason }, 'place search failed')
      // Saved toilets still answer, so search degrades instead of failing. With nothing to show, say so.
      if (locations.value.length === 0)
        throw new AppError('search_unavailable', 'Place search is not available right now')
      return c.json({ places: [], locations: locations.value }, 200)
    }
    return c.json({ places: places.value, locations: locations.value }, 200)
  }
