import { createRoute, z, type RouteHandler } from '@hono/zod-openapi'
import { requireAdmin, type AuthedEnv } from '../auth/roles'
import type { Analytics } from '../services/analytics'

const GranularitySchema = z.enum(['day', 'month', 'year'])
const SeriesSchema = z.object({
  granularity: GranularitySchema,
  points: z.array(z.object({ period: z.string(), value: z.number().int().min(0) })),
})
const SummarySchema = z.object({
  activeUsersToday: z.number().int().min(0),
  newUsersToday: z.number().int().min(0),
  totalLocations: z.number().int().min(0),
  pendingLocations: z.number().int().min(0),
  asOf: z.iso.datetime(),
})

const query = z.object({ granularity: GranularitySchema })
const ok = (schema: z.ZodType, description: string) => ({
  200: { description, content: { 'application/json': { schema } } },
})

/** GET /v1/admin/analytics/summary: the four counts (FR-060 to FR-063). Admin only (FR-029). */
export const summaryRoute = createRoute({
  method: 'get',
  path: '/v1/admin/analytics/summary',
  middleware: [requireAdmin] as const,
  responses: ok(SummarySchema, 'The four counts'),
})

export const registeredUsersRoute = createRoute({
  method: 'get',
  path: '/v1/admin/analytics/registered-users',
  middleware: [requireAdmin] as const,
  request: { query },
  responses: ok(SeriesSchema, 'Total registered users per period'),
})

export const activeUsersRoute = createRoute({
  method: 'get',
  path: '/v1/admin/analytics/active-users',
  middleware: [requireAdmin] as const,
  request: { query },
  responses: ok(SeriesSchema, 'Different active users per period'),
})

export const summaryHandler =
  (analytics: Analytics): RouteHandler<typeof summaryRoute, AuthedEnv> =>
  async (c) =>
    c.json(await analytics.summary(), 200)

export const registeredUsersHandler =
  (analytics: Analytics): RouteHandler<typeof registeredUsersRoute, AuthedEnv> =>
  async (c) =>
    c.json(await analytics.registeredUsers(c.req.valid('query').granularity), 200)

export const activeUsersHandler =
  (analytics: Analytics): RouteHandler<typeof activeUsersRoute, AuthedEnv> =>
  async (c) =>
    c.json(await analytics.activeUsers(c.req.valid('query').granularity), 200)
