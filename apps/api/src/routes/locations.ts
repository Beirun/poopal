import { createRoute, z, type RouteHandler } from '@hono/zod-openapi'
import {
  LatSchema,
  LIMITS,
  ListItemSchema,
  LngSchema,
  LocationDetailsSchema,
  MapPointSchema,
  NearbyPointSchema,
  NewLocationSchema,
  SuggestionItemSchema,
  VoteRequestSchema,
  VoteResultSchema,
} from '@poopal/shared'
import {
  optionalUser,
  requireAdmin,
  requireUser,
  type AuthedEnv,
  type OptionalAuthEnv,
} from '../auth/roles'
import { db } from '../db/client'
import { systemClock } from '../lib/clock'
import { AppError } from '../lib/errors'
import type { Geocoder } from '../services/geocoder'
import { decideLocation } from '../services/decisions'
import { suggestLocation } from '../services/suggestions'
import {
  approvedInBox,
  decodeListCursor,
  listLocations,
  locationDetails,
  mySuggestions,
  nearestApproved,
  parseBoundingBox,
} from '../services/locations'
import { photoStorage } from '../services/storage'
import { castVote } from '../services/votes'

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

/**
 * GET /v1/locations/list: the list drawer. What a caller sees depends on their role (FR-049), so the token
 * is read when there is one and the route also works without. Registered before `{id}` so "list" is not
 * taken for an id.
 */
export const listRoute = createRoute({
  method: 'get',
  path: '/v1/locations/list',
  middleware: [optionalUser] as const,
  request: {
    query: z.object({
      cursor: z
        .string()
        .refine((text) => decodeListCursor(text) !== null, 'That cursor is not one the list gave')
        .optional(),
      limit: z.coerce.number().int().min(1).max(100).default(50),
    }),
  },
  responses: {
    200: {
      description: 'One page of locations',
      content: {
        'application/json': {
          schema: z.object({
            items: z.array(ListItemSchema),
            nextCursor: z.string().nullable(),
          }),
        },
      },
    },
  },
})

export const listHandler: RouteHandler<typeof listRoute, OptionalAuthEnv> = async (c) => {
  const { cursor, limit } = c.req.valid('query')
  const viewer = c.get('user')
  return c.json(
    await listLocations(db, viewer ? { id: viewer.id, role: viewer.role } : null, {
      cursor: cursor ? decodeListCursor(cursor) : null,
      limit,
    }),
    200,
  )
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

/** POST /v1/locations: suggest a toilet. A regular user's goes to review, an admin's is approved (FR-044 to FR-046). */
export const suggestRoute = createRoute({
  method: 'post',
  path: '/v1/locations',
  middleware: [requireUser] as const,
  request: {
    body: { content: { 'application/json': { schema: NewLocationSchema } }, required: true },
  },
  responses: {
    201: {
      description: 'Saved',
      content: { 'application/json': { schema: LocationDetailsSchema } },
    },
  },
})

export const suggestHandler =
  (geocoder: Geocoder): RouteHandler<typeof suggestRoute, AuthedEnv> =>
  async (c) => {
    const user = c.get('user')
    const created = await suggestLocation(
      db,
      { geocoder, storage: photoStorage() },
      { id: user.id, role: user.role },
      c.req.valid('json'),
      systemClock.now(),
    )
    return c.json(created, 201)
  }

/** POST /v1/locations/{id}/decision: an admin approves or disapproves a pending suggestion (FR-054 to FR-057). */
export const decisionRoute = createRoute({
  method: 'post',
  path: '/v1/locations/{id}/decision',
  middleware: [requireAdmin] as const,
  request: {
    params: z.object({ id: z.uuid() }),
    body: {
      content: {
        'application/json': { schema: z.object({ decision: z.enum(['approve', 'disapprove']) }) },
      },
      required: true,
    },
  },
  responses: {
    200: {
      description: 'Decision applied',
      content: { 'application/json': { schema: LocationDetailsSchema } },
    },
  },
})

export const decisionHandler: RouteHandler<typeof decisionRoute, AuthedEnv> = async (c) => {
  const admin = c.get('user')
  const decided = await decideLocation(
    db,
    photoStorage(),
    { id: admin.id },
    c.req.valid('param').id,
    c.req.valid('json').decision,
  )
  return c.json(decided, 200)
}

/**
 * PUT /v1/locations/{id}/vote: a regular user sets, switches, or takes back their vote on a pending
 * suggestion (FR-052a to FR-052d). Admins and the submitter get 403, a decided location 409.
 */
export const voteRoute = createRoute({
  method: 'put',
  path: '/v1/locations/{id}/vote',
  middleware: [requireUser] as const,
  request: {
    params: z.object({ id: z.uuid() }),
    body: { content: { 'application/json': { schema: VoteRequestSchema } }, required: true },
  },
  responses: {
    200: {
      description: "The new count and the caller's vote",
      content: { 'application/json': { schema: VoteResultSchema } },
    },
  },
})

export const voteHandler: RouteHandler<typeof voteRoute, AuthedEnv> = async (c) => {
  const user = c.get('user')
  const result = await castVote(
    db,
    { id: user.id, role: user.role },
    c.req.valid('param').id,
    c.req.valid('json').vote,
  )
  return c.json(result, 200)
}

/** GET /v1/me/suggestions: the caller's own suggestions, in any status, newest first (FR-052e). */
export const mySuggestionsRoute = createRoute({
  method: 'get',
  path: '/v1/me/suggestions',
  middleware: [requireUser] as const,
  responses: {
    200: {
      description: "The caller's suggestions",
      content: {
        'application/json': { schema: z.object({ items: z.array(SuggestionItemSchema) }) },
      },
    },
  },
})

export const mySuggestionsHandler: RouteHandler<typeof mySuggestionsRoute, AuthedEnv> = async (c) =>
  c.json({ items: await mySuggestions(db, c.get('user').id) }, 200)
