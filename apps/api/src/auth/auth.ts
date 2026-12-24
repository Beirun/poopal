import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { APIError } from 'better-auth/api'
import { bearer } from 'better-auth/plugins'
import { LIMITS } from '@poopal/shared'
import { db } from '../db/client'
import * as schema from '../db/schema'
import { config } from '../lib/config'
import { sendMail } from './mailer'

export const auth = betterAuth({
  baseURL: config.baseUrl,
  secret: config.authSecret,
  trustedOrigins: config.allowedOrigins,
  database: drizzleAdapter(db, { provider: 'pg', schema }),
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
  plugins: [bearer()],
  user: {
    additionalFields: {
      // data-model.md user.role: clients can never set it (FR-028).
      role: { type: 'string', required: false, defaultValue: 'user', input: false },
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
