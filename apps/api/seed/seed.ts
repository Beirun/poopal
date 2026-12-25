// Sample data for development: a test user, a second user, two admins, and approved toilet locations
// (FR-078). Safe to run more than once.
import { eq } from 'drizzle-orm'
import { auth } from '../src/auth/auth'
import { db, sql } from '../src/db/client'
import { user } from '../src/db/schema'
import { seedAnalytics } from './analytics'
import { seedLocations, seedPending } from './locations'
import type { Role } from '@poopal/shared'

export const SEED_PASSWORD = 'poopal-dev-1234'

export const SEED_USERS: { email: string; name: string; role: Role }[] = [
  { email: 'user@poopal.test', name: 'Test User', role: 'user' },
  { email: 'user2@poopal.test', name: 'Second Test User', role: 'user' },
  { email: 'admin@poopal.test', name: 'Test Admin', role: 'admin' },
  { email: 'admin2@poopal.test', name: 'Second Test Admin', role: 'admin' },
]

export async function runSeed() {
  for (const account of SEED_USERS) {
    const existing = await db
      .select({ id: user.id })
      .from(user)
      .where(eq(user.email, account.email))
    if (existing.length === 0) {
      await auth.api.signUpEmail({
        body: { email: account.email, password: SEED_PASSWORD, name: account.name },
      })
    }
    // Sign-up can never create an admin, so the role is set directly in the database.
    await db.update(user).set({ role: account.role }).where(eq(user.email, account.email))
  }
  await seedLocations(db)
  await seedPending(db)
  await seedAnalytics(db)
}

const isMain =
  process.argv[1] !== undefined && import.meta.url.endsWith(process.argv[1].split('/').pop() ?? '')
if (isMain && !process.env.VITEST) {
  await runSeed()
  console.log(`Seeded ${SEED_USERS.length} accounts. Password for all of them: ${SEED_PASSWORD}`)
  await sql.end()
}
