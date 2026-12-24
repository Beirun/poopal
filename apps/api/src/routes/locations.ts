import { createRoute, z, type RouteHandler } from '@hono/zod-openapi'
import { LatSchema, LIMITS, LngSchema, NearbyPointSchema } from '@poopal/shared'
import type { OptionalAuthEnv } from '../auth/roles'
import { db } from '../db/client'
import { nearestApproved } from '../services/locations'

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
