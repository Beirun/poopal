import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi'
import { LIMITS, MeSchema, ProfileSchema, ProfileUpdateSchema } from '@poopal/shared'
import { and, count, eq } from 'drizzle-orm'
import { cors } from 'hono/cors'
import { secureHeaders } from 'hono/secure-headers'
import { auth } from './auth/auth'
import { requireUser, type OptionalAuthEnv } from './auth/roles'
import { db } from './db/client'
import { toiletLocation } from './db/schema'
import { config } from './lib/config'
import { AppError, errorBody } from './lib/errors'
import { logger } from './lib/logger'
import {
  changesHandler,
  changesRoute,
  deleteEntryHandler,
  deleteEntryRoute,
  putEntryHandler,
  putEntryRoute,
} from './routes/entries'
import { devResetRoutes } from './routes/dev-reset'
import { eventsRoutes } from './routes/events'
import { geocodeHandler, geocodeRoute } from './routes/geocode'
import { uploadHandler, uploadRoute } from './routes/uploads'
import {
  bboxHandler,
  bboxRoute,
  decisionHandler,
  decisionRoute,
  voteHandler,
  voteRoute,
  mySuggestionsHandler,
  mySuggestionsRoute,
  detailsHandler,
  detailsRoute,
  listHandler,
  listRoute,
  nearbyHandler,
  nearbyRoute,
  suggestHandler,
  suggestRoute,
} from './routes/locations'
import { activityHandler, activityRoute } from './routes/activity'
import {
  activeUsersHandler,
  activeUsersRoute,
  registeredUsersHandler,
  registeredUsersRoute,
  summaryHandler,
  summaryRoute,
} from './routes/analytics'
import { resetPageRoutes } from './routes/reset-page'
import { createAnalytics } from './services/analytics'
import { defaultGeocoder, type Geocoder } from './services/geocoder'
import { readProfile, updateProfile } from './services/profile'
import { hub as defaultHub, type Hub } from './services/realtime'

const meRoute = createRoute({
  method: 'get',
  path: '/v1/me',
  middleware: [requireUser] as const,
  responses: {
    200: {
      description: 'Profile, role, and suggestion quota',
      content: { 'application/json': { schema: MeSchema } },
    },
  },
})

const profileRoute = createRoute({
  method: 'patch',
  path: '/v1/me/profile',
  middleware: [requireUser] as const,
  request: {
    body: { content: { 'application/json': { schema: ProfileUpdateSchema } }, required: true },
  },
  responses: {
    200: {
      description: 'The personal details after the change',
      content: { 'application/json': { schema: ProfileSchema.extend({ name: z.string() }) } },
    },
  },
})

export type AppOptions = {
  hub?: Hub
  pingIntervalMs?: number
  geocoder?: Geocoder
  /** Mounts the development-only reset route. Defaults to on outside production. */
  devReset?: boolean
  /** How long analytics answers are kept, in ms. Tests pass 0 to always read fresh. */
  analyticsTtlMs?: number
}

export function buildApp(options: AppOptions = {}) {
  const app = new OpenAPIHono<OptionalAuthEnv>({
    // The contract says validation failures are 422 with a stable code.
    defaultHook: (result, c) => {
      if (!result.success)
        return c.json(errorBody(new AppError('validation_failed', result.error.message)), 422)
    },
  })

  // Browsers are asked not to sniff types or frame the pages. The API itself serves JSON, plus one small page.
  app.use('*', secureHeaders({ crossOriginResourcePolicy: false, crossOriginOpenerPolicy: false }))

  // Only the configured origins may call the API from a browser or the Tauri webview. The bearer token
  // comes back in a response header, so the webview must be allowed to read it.
  app.use(
    '*',
    cors({
      origin: (origin) => (config.allowedOrigins.includes(origin) ? origin : null),
      allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowHeaders: ['authorization', 'content-type'],
      exposeHeaders: ['set-auth-token'],
      maxAge: 600,
    }),
  )

  app.on(['GET', 'POST'], '/api/auth/*', (c) => auth.handler(c.req.raw))

  const analytics = createAnalytics(
    db,
    options.analyticsTtlMs === undefined
      ? {}
      : { summaryTtlMs: options.analyticsTtlMs, seriesTtlMs: options.analyticsTtlMs },
  )

  // Chain the .openapi(...) routes first. Plain routes added before them lose the route types.
  const routes = app
    .openapi(nearbyRoute, nearbyHandler)
    .openapi(bboxRoute, bboxHandler)
    .openapi(listRoute, listHandler)
    .openapi(detailsRoute, detailsHandler)
    .openapi(geocodeRoute, geocodeHandler(options.geocoder ?? defaultGeocoder()))
    .openapi(decisionRoute, decisionHandler)
    .openapi(voteRoute, voteHandler)
    .openapi(mySuggestionsRoute, mySuggestionsHandler)
    .openapi(suggestRoute, suggestHandler(options.geocoder ?? defaultGeocoder()))
    .openapi(uploadRoute, uploadHandler)
    .openapi(activityRoute, activityHandler)
    .openapi(summaryRoute, summaryHandler(analytics))
    .openapi(registeredUsersRoute, registeredUsersHandler(analytics))
    .openapi(activeUsersRoute, activeUsersHandler(analytics))
    .openapi(changesRoute, changesHandler)
    .openapi(putEntryRoute, putEntryHandler)
    .openapi(deleteEntryRoute, deleteEntryHandler)
    .openapi(meRoute, async (c) => {
      const user = c.get('user')
      const rows = await db
        .select({ pending: count() })
        .from(toiletLocation)
        .where(and(eq(toiletLocation.submittedBy, user.id), eq(toiletLocation.status, 'pending')))
      const pending = rows[0]?.pending ?? 0
      return c.json(
        {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          suggestions: { pending, limit: user.role === 'admin' ? null : LIMITS.suggestionPending },
          profile: await readProfile(db, user.id),
        },
        200,
      )
    })
    .openapi(profileRoute, async (c) => {
      const { profile, name } = await updateProfile(db, c.get('user').id, c.req.valid('json'))
      return c.json({ ...profile, name }, 200)
    })

  app.route(
    '/v1/events',
    eventsRoutes({
      hub: options.hub ?? defaultHub,
      pingIntervalMs: options.pingIntervalMs ?? LIMITS.pingIntervalMs,
    }),
  )

  app.route('/', resetPageRoutes())

  // Only outside production, and only when asked for. Browser tests use it to start clean.
  if (options.devReset ?? config.nodeEnv !== 'production') app.route('/', devResetRoutes())

  app.doc('/openapi.json', { openapi: '3.1.0', info: { title: 'Poopal API', version: '0.1.0' } })

  app.notFound((c) => c.json(errorBody(new AppError('not_found', 'Not found')), 404))
  app.onError((error, c) => {
    if (error instanceof AppError) return c.json(errorBody(error), error.status)
    logger.error({ err: error }, 'unhandled error')
    return c.json({ message: 'Something went wrong' }, 500)
  })

  return routes
}

export type AppType = ReturnType<typeof buildApp>
