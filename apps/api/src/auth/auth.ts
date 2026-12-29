import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { APIError, createAuthMiddleware } from 'better-auth/api'
import { bearer } from 'better-auth/plugins'
import { LIMITS, SignUpDetailsSchema } from '@poopal/shared'
import { db } from '../db/client'
import * as schema from '../db/schema'
import { config } from '../lib/config'
import { sendMail } from './mailer'

/**
 * How often one address may call the routes that take a password or send an email, per window in seconds.
 * Guessing passwords and flooding someone's inbox are the abuses these stop. The counts are kept in memory
 * on each API instance, so with several instances the real limit is that many times higher.
 */
export const RATE_LIMIT_RULES: Record<string, { window: number; max: number }> = {
  '/sign-in/email': { window: 60, max: 10 },
  '/sign-up/email': { window: 60, max: 10 },
  '/request-password-reset': { window: 60, max: 5 },
  '/reset-password': { window: 60, max: 10 },
  '/change-password': { window: 60, max: 10 },
  '/delete-user': { window: 60, max: 5 },
}

export function createAuth(options: { rateLimit?: { enabled: boolean } } = {}) {
  return betterAuth({
    baseURL: config.baseUrl,
    secret: config.authSecret,
    trustedOrigins: config.allowedOrigins,
    database: drizzleAdapter(db, { provider: 'pg', schema }),
    rateLimit: {
      enabled: options.rateLimit?.enabled ?? config.rateLimit.enabled,
      window: 60,
      max: 200,
      customRules: RATE_LIMIT_RULES,
    },
    emailAndPassword: {
      enabled: true,
      // FR-073: the reset link lasts one hour and works once.
      resetPasswordTokenExpiresIn: LIMITS.resetTokenTtlSeconds,
      sendResetPassword: async ({ user, url }) => {
        await sendMail({
          to: user.email,
          subject: 'Reset your Poopal password',
          text: `Open this link to choose a new password:\n${url}\n`,
        })
      },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        const body = (ctx.body ?? {}) as Record<string, unknown>
        // FR-072a, FR-072b: a sign-up carries the personal details and the agreement to both policies.
        if (ctx.path === '/sign-up/email') {
          const details = SignUpDetailsSchema.safeParse(body)
          if (!details.success)
            throw new APIError('BAD_REQUEST', {
              message: details.error.issues[0]?.message ?? 'Some details are missing',
            })
        }
        // FR-074c: personal details change only through PATCH /v1/me/profile, which keeps the 60-day lock.
        if (ctx.path === '/update-user') {
          const blocked = Object.keys(body).filter((key) => key !== 'name' && key !== 'image')
          if (blocked.length)
            throw new APIError('BAD_REQUEST', {
              message: 'Change personal details in Personal Info',
            })
        }
        // FR-075: deleting an account always asks for the password again, even in a session that is still
        // "fresh" from signing in, because deleting cannot be undone.
        if (ctx.path === '/delete-user') {
          const password = body.password
          if (typeof password !== 'string' || password === '')
            throw new APIError('BAD_REQUEST', {
              message: 'Enter your password to delete your account',
            })
        }
      }),
    },
    databaseHooks: {
      user: {
        create: {
          // The sign-up hook above already checked the details, so the agreement was given now.
          before: async (user) => ({
            data: {
              ...user,
              firstName: (user as { firstName?: string }).firstName?.trim(),
              lastName: (user as { lastName?: string }).lastName?.trim(),
              termsAcceptedAt: new Date(),
            },
          }),
        },
      },
    },
    plugins: [bearer()],
    user: {
      additionalFields: {
        // data-model.md user.role: clients can never set it (FR-028).
        role: { type: 'string', required: false, defaultValue: 'user', input: false },
        // data-model.md user.first_name, last_name, gender, birthdate: given at sign-up (FR-072a).
        firstName: { type: 'string', required: false, input: true },
        lastName: { type: 'string', required: false, input: true },
        gender: { type: 'string', required: false, input: true },
        birthdate: { type: 'string', required: false, input: true },
        genderChangedAt: { type: 'date', required: false, input: false },
        birthdateChangedAt: { type: 'date', required: false, input: false },
        termsAcceptedAt: { type: 'date', required: false, input: false },
      },
      deleteUser: {
        enabled: true,
        // FR-075: admin accounts are removed by the team, not in the app.
        beforeDelete: async (user) => {
          if ((user as { role?: string }).role === 'admin') {
            throw new APIError('FORBIDDEN', {
              message: 'Admin accounts cannot be deleted in the app',
            })
          }
        },
      },
    },
  })
}

export const auth = createAuth()
