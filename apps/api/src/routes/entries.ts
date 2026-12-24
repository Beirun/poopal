import { createRoute, z, type RouteHandler } from '@hono/zod-openapi'
import { EntryChangeSchema, EntrySchema, NewEntrySchema } from '@poopal/shared'
import { requireUser, type AuthedEnv } from '../auth/roles'
import { db } from '../db/client'
import { systemClock } from '../lib/clock'
import { createEntry, deleteEntry, entryChanges } from '../services/entries'

const IdParam = z.object({ id: z.uuid() })
const entryResponse = (description: string) => ({
  description,
  content: { 'application/json': { schema: EntrySchema } },
})

/** PUT /v1/entries/{id}: create an entry, safe to repeat (FR-025, FR-026). */
export const putEntryRoute = createRoute({
  method: 'put',
  path: '/v1/entries/{id}',
  middleware: [requireUser] as const,
  request: {
    params: IdParam,
    body: { content: { 'application/json': { schema: NewEntrySchema } }, required: true },
  },
  responses: {
    200: entryResponse('Already existed, returned unchanged'),
    201: entryResponse('Created'),
  },
})

export const putEntryHandler: RouteHandler<typeof putEntryRoute, AuthedEnv> = async (c) => {
  const { id } = c.req.valid('param')
  const result = await createEntry(db, c.get('user').id, id, c.req.valid('json'), systemClock.now())
  return result.created ? c.json(result.entry, 201) : c.json(result.entry, 200)
}

export const deleteEntryRoute = createRoute({
  method: 'delete',
  path: '/v1/entries/{id}',
  middleware: [requireUser] as const,
  request: { params: IdParam },
  responses: { 204: { description: 'Deleted, or already gone' } },
})

export const deleteEntryHandler: RouteHandler<typeof deleteEntryRoute, AuthedEnv> = async (c) => {
  await deleteEntry(db, c.get('user').id, c.req.valid('param').id, systemClock.now())
  return c.body(null, 204)
}

export const changesRoute = createRoute({
  method: 'get',
  path: '/v1/entries/changes',
  middleware: [requireUser] as const,
  request: {
    query: z.object({
      since: z.coerce.number().int().min(0).default(0),
      limit: z.coerce.number().int().min(1).max(500).default(200),
    }),
  },
  responses: {
    200: {
      description: 'Entries changed since the cursor',
      content: {
        'application/json': {
          schema: z.object({
            items: z.array(EntryChangeSchema),
            cursor: z.number().int(),
            hasMore: z.boolean(),
          }),
        },
      },
    },
  },
})

export const changesHandler: RouteHandler<typeof changesRoute, AuthedEnv> = async (c) => {
  const { since, limit } = c.req.valid('query')
  return c.json(await entryChanges(db, c.get('user').id, since, limit), 200)
}
