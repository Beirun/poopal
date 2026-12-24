import type { Role } from '@poopal/shared'
import { createMiddleware } from 'hono/factory'
import { AppError, errorBody } from '../lib/errors'
import { auth } from './auth'

export type AuthUser = { id: string; email: string; name: string; role: Role }

/** For routes behind requireUser or requireAdmin: the user is always set. */
export type AuthedEnv = { Variables: { user: AuthUser } }
/** For routes behind optionalUser: the user is set only when a valid token was sent. */
export type OptionalAuthEnv = { Variables: { user?: AuthUser } }

async function sessionUser(headers: Headers): Promise<AuthUser | null> {
  const session = await auth.api.getSession({ headers })
  if (!session) return null
  const user = session.user as typeof session.user & { role?: string | null }
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role === 'admin' ? 'admin' : 'user',
  }
}

const reject = (code: 'unauthenticated' | 'forbidden', message: string) => {
  const error = new AppError(code, message)
  return Response.json(errorBody(error), { status: error.status })
}

/** 401 without a valid token. */
export const requireUser = createMiddleware<AuthedEnv>(async (c, next) => {
  const user = await sessionUser(c.req.raw.headers)
  if (!user) return reject('unauthenticated', 'Sign in to continue')
  c.set('user', user)
  await next()
})

/** 401 without a valid token, 403 unless the user is an admin. The server decides (FR-029). */
export const requireAdmin = createMiddleware<AuthedEnv>(async (c, next) => {
  const user = await sessionUser(c.req.raw.headers)
  if (!user) return reject('unauthenticated', 'Sign in to continue')
  if (user.role !== 'admin') return reject('forbidden', 'This needs an admin account')
  c.set('user', user)
  await next()
})

/** Attaches the user when a valid token is sent and lets the request through otherwise. */
export const optionalUser = createMiddleware<OptionalAuthEnv>(async (c, next) => {
  const user = await sessionUser(c.req.raw.headers)
  if (user) c.set('user', user)
  await next()
})
