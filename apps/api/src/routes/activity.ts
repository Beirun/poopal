import { createRoute, z, type RouteHandler } from '@hono/zod-openapi'
import { requireUser, type AuthedEnv } from '../auth/roles'
import { db } from '../db/client'
import { systemClock } from '../lib/clock'
import { recordActivity } from '../services/activity'

/** POST /v1/activity: the signed-in user opened the app, came back to it, or signed in (FR-066). */
export const activityRoute = createRoute({
  method: 'post',
  path: '/v1/activity',
  middleware: [requireUser] as const,
  request: {
    body: {
      content: {
        'application/json': {
          schema: z.object({
            occurredAt: z.iso
              .datetime({ offset: true })
              .refine((text) => !Number.isNaN(Date.parse(text)), 'That is not a real date'),
          }),
        },
      },
      required: true,
    },
  },
  responses: { 204: { description: 'Recorded, or already recorded for that day' } },
})

export const activityHandler: RouteHandler<typeof activityRoute, AuthedEnv> = async (c) => {
  await recordActivity(
    db,
    c.get('user').id,
    new Date(c.req.valid('json').occurredAt),
    systemClock.now(),
  )
  return c.body(null, 204)
}
