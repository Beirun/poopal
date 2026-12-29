// Sample data for development: a test user, a second user, two admins, and approved toilet locations
// (FR-078). Safe to run more than once.
import { and, eq, isNull } from 'drizzle-orm'
import { auth } from '../src/auth/auth'
import { db, sql } from '../src/db/client'
import { user } from '../src/db/schema'
import { seedAnalytics } from './analytics'
import { seedLocations, seedPending } from './locations'
import type { Gender, Role } from '@poopal/shared'

export const SEED_PASSWORD = 'poopal-dev-1234'

type SeedUser = {
  email: string
  name: string
  role: Role
  firstName: string
  lastName: string
  gender: Gender
  birthdate: string
}

export const SEED_USERS: SeedUser[] = [
  {
    email: 'user@poopal.test',
    name: 'Test User',
    role: 'user',
    firstName: 'Test',
    lastName: 'User',
    gender: 'female',
    birthdate: '1996-04-12',
  },
  {
    email: 'user2@poopal.test',
    name: 'Second Test User',
    role: 'user',
    firstName: 'Second',
    lastName: 'User',
    gender: 'male',
    birthdate: '1990-09-03',
  },
  {
    email: 'admin@poopal.test',
    name: 'Test Admin',
    role: 'admin',
    firstName: 'Test',
    lastName: 'Admin',
    gender: 'unspecified',
    birthdate: '1988-01-20',
  },
  {
    email: 'admin2@poopal.test',
    name: 'Second Test Admin',
    role: 'admin',
    firstName: 'Second',
    lastName: 'Admin',
    gender: 'female',
    birthdate: '1985-06-30',
  },
]

export async function runSeed() {
  for (const account of SEED_USERS) {
    const existing = await db
      .select({ id: user.id })
      .from(user)
      .where(eq(user.email, account.email))
    if (existing.length === 0) {
      await auth.api.signUpEmail({
        body: {
          email: account.email,
          password: SEED_PASSWORD,
          name: account.name,
          firstName: account.firstName,
          lastName: account.lastName,
          gender: account.gender,
          birthdate: account.birthdate,
          acceptTerms: true,
        } as { email: string; password: string; name: string },
      })
    }
    // Sign-up can never create an admin, so the role is set directly in the database.
    await db.update(user).set({ role: account.role }).where(eq(user.email, account.email))
    // A stack seeded before personal details existed gets them now, once (FR-072a).
    await db
      .update(user)
      .set({
        firstName: account.firstName,
        lastName: account.lastName,
        gender: account.gender,
        birthdate: account.birthdate,
      })
      .where(and(eq(user.email, account.email), isNull(user.firstName)))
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
