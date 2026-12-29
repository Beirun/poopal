// Personal details and the 60-day lock on gender and birthdate (FR-074a to FR-074c).
import { LIMITS, type Profile, type ProfileUpdate } from '@poopal/shared'
import { eq } from 'drizzle-orm'
import type { Db } from '../db/client'
import { user } from '../db/schema'
import { AppError } from '../lib/errors'

const DAY_MS = 86_400_000

type Row = {
  firstName: string | null
  lastName: string | null
  gender: string | null
  birthdate: string | null
  genderChangedAt: Date | null
  birthdateChangedAt: Date | null
}

/** When a field changed at `changedAt` opens again, or null when it is open now. */
function lockedUntil(changedAt: Date | null, now: Date): Date | null {
  if (!changedAt) return null
  const until = new Date(changedAt.getTime() + LIMITS.profileLockDays * DAY_MS)
  return until > now ? until : null
}

const toProfile = (row: Row, now: Date): Profile => ({
  firstName: row.firstName,
  lastName: row.lastName,
  gender: row.gender as Profile['gender'],
  birthdate: row.birthdate,
  genderLockedUntil: lockedUntil(row.genderChangedAt, now)?.toISOString() ?? null,
  birthdateLockedUntil: lockedUntil(row.birthdateChangedAt, now)?.toISOString() ?? null,
})

const select = {
  firstName: user.firstName,
  lastName: user.lastName,
  gender: user.gender,
  birthdate: user.birthdate,
  genderChangedAt: user.genderChangedAt,
  birthdateChangedAt: user.birthdateChangedAt,
}

export async function readProfile(db: Db, userId: string, now = new Date()): Promise<Profile> {
  const [row] = await db.select(select).from(user).where(eq(user.id, userId))
  if (!row) throw new AppError('not_found', 'That account does not exist')
  return toProfile(row, now)
}

/**
 * Applies a change to the personal details. Gender and birthdate each lock for 60 days after a change, and
 * setting either to the value it already has is not a change. A refused field refuses the whole request, so
 * nothing in it is saved. The row is locked while it is checked, so two requests cannot both get through.
 */
export async function updateProfile(
  db: Db,
  userId: string,
  change: ProfileUpdate,
  now = new Date(),
): Promise<{ profile: Profile; name: string }> {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select({ ...select, name: user.name })
      .from(user)
      .where(eq(user.id, userId))
      .for('update')
    if (!row) throw new AppError('not_found', 'That account does not exist')

    const next: Partial<typeof user.$inferInsert> = {}
    if (change.firstName !== undefined) next.firstName = change.firstName
    if (change.lastName !== undefined) next.lastName = change.lastName
    if (change.name !== undefined) next.name = change.name

    for (const field of ['gender', 'birthdate'] as const) {
      const value = change[field]
      if (value === undefined || value === row[field]) continue
      const changedAt = field === 'gender' ? row.genderChangedAt : row.birthdateChangedAt
      const until = lockedUntil(changedAt, now)
      if (until)
        throw new AppError(
          'field_locked',
          `Your ${field} can be changed again on ${until.toISOString().slice(0, 10)}`,
          { field, until: until.toISOString() },
        )
      next[field] = value
      if (field === 'gender') next.genderChangedAt = now
      else next.birthdateChangedAt = now
    }

    if (Object.keys(next).length) await tx.update(user).set(next).where(eq(user.id, userId))
    const merged = { ...row, ...next } as Row & { name: string }
    return { profile: toProfile(merged, now), name: merged.name }
  })
}
