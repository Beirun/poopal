import { createRoute, z, type RouteHandler } from '@hono/zod-openapi'
import { LIMITS, PHOTO_CONTENT_TYPES } from '@poopal/shared'
import { requireUser, type AuthedEnv } from '../auth/roles'
import { db } from '../db/client'
import { createUploadTicket } from '../services/uploads'
import { photoStorage } from '../services/storage'

/** POST /v1/uploads/photos: a ticket to upload one photo straight to storage (FR-043). */
export const uploadRoute = createRoute({
  method: 'post',
  path: '/v1/uploads/photos',
  middleware: [requireUser] as const,
  request: {
    body: {
      required: true,
      content: {
        'application/json': {
          schema: z.object({
            contentType: z.enum(PHOTO_CONTENT_TYPES),
            sizeBytes: z.number().int().min(1).max(LIMITS.photoMaxBytes),
          }),
        },
      },
    },
  },
  responses: {
    201: {
      description: 'A ticket to upload one photo',
      content: {
        'application/json': {
          schema: z.object({
            photoId: z.uuid(),
            uploadUrl: z.url(),
            headers: z.record(z.string(), z.string()),
          }),
        },
      },
    },
  },
})

export const uploadHandler: RouteHandler<typeof uploadRoute, AuthedEnv> = async (c) => {
  const ticket = await createUploadTicket(db, photoStorage(), c.get('user').id, c.req.valid('json'))
  return c.json(ticket, 201)
}
