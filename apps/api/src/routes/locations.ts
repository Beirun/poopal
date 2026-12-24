import { createRoute, z, type RouteHandler } from '@hono/zod-openapi'
import {
  LatSchema,
  LIMITS,
  LngSchema,
  LocationDetailsSchema,
  MapPointSchema,
  NearbyPointSchema,
} from '@poopal/shared'
import { optionalUser, type OptionalAuthEnv } from '../auth/roles'
import { db } from '../db/client'
import { AppError } from '../lib/errors'
import {
  approvedInBox,
  locationDetails,
  nearestApproved,
  parseBoundingBox,
} from '../services/locations'
import { photoStorage } from '../services/storage'

/** GET /v1/locations/nearby: public, feeds the Log new entry drawer (FR-015). */
export const nearbyRoute = createRoute({
  method: 'get',
  path: '/v1/locations/nearby',
  request: {
    query: z.object({
      lat: z.coerce.number().pipe(LatSchema),
      lng: z.coerce.number().pipe(LngSchema),
      limit: z.coerce.number().int().min(1).max(LIMITS.nearbyLimit).default(LIMITS.nearbyLimit),
    }),
  },
  responses: {
    200: {
      description: 'Approved toilets, nearest first',
      content: { 'application/json': { schema: z.object({ items: z.array(NearbyPointSchema) }) } },
    },
  },
})

export const nearbyHandler: RouteHandler<typeof nearbyRoute, OptionalAuthEnv> = async (c) => {
  const { lat, lng, limit } = c.req.valid('query')
  return c.json({ items: await nearestApproved(db, { lat, lng }, limit) }, 200)
}

/** GET /v1/locations?bbox=: the approved toilets in the map area, public (FR-031, SC-008). */
export const bboxRoute = createRoute({
  method: 'get',
  path: '/v1/locations',
  request: {
    query: z.object({
      bbox: z
        .string()
        .refine(
          (text) => parseBoundingBox(text) !== null,
          'Use minLng,minLat,maxLng,maxLat, inside the globe',
        )
        .openapi({ example: '120.9,14.5,121.1,14.7', description: 'minLng,minLat,maxLng,maxLat' }),
    }),
  },
  responses: {
    200: {
      description: 'Approved toilets in the area',
      content: { 'application/json': { schema: z.object({ items: z.array(MapPointSchema) }) } },
    },
  },
})

export const bboxHandler: RouteHandler<typeof bboxRoute, OptionalAuthEnv> = async (c) => {
  const box = parseBoundingBox(c.req.valid('query').bbox)!
  return c.json({ items: await approvedInBox(db, box, LIMITS.mapPointsMax) }, 200)
}

/** GET /v1/locations/{id}: the details drawer. Public for approved locations (FR-023, FR-024, FR-035). */
export const detailsRoute = createRoute({
  method: 'get',
  path: '/v1/locations/{id}',
  middleware: [optionalUser] as const,
  request: { params: z.object({ id: z.uuid() }) },
  responses: {
    200: {
      description: 'The location',
      content: { 'application/json': { schema: LocationDetailsSchema } },
    },
  },
})

export const detailsHandler: RouteHandler<typeof detailsRoute, OptionalAuthEnv> = async (c) => {
  const viewer = c.get('user')
  const found = await locationDetails(
    db,
    photoStorage(),
    c.req.valid('param').id,
    viewer ? { id: viewer.id, role: viewer.role } : null,
  )
  // Hidden and missing look the same, so a hidden suggestion cannot be found by guessing ids.
  if (!found) throw new AppError('not_found', 'That toilet is not available')
  return c.json(found, 200)
}
