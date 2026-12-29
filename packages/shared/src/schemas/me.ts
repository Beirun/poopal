import { z } from 'zod'
import { GENDERS, ROLES } from '../enums'
import { LIMITS } from '../limits'

/** `YYYY-MM-DD` for a real calendar day. */
const isCalendarDay = (text: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false
  const [y, m, d] = text.split('-').map(Number) as [number, number, number]
  const date = new Date(Date.UTC(y, m - 1, d))
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d
}

/** Whole years between a birthdate and a day, both `YYYY-MM-DD`. */
export function ageOn(birthdate: string, today: string): number {
  const [by, bm, bd] = birthdate.split('-').map(Number) as [number, number, number]
  const [ty, tm, td] = today.split('-').map(Number) as [number, number, number]
  return ty - by - (tm < bm || (tm === bm && td < bd) ? 1 : 0)
}

const todayText = () => {
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

/** A name of 1 to 50 characters once trimmed (FR-074a). */
export const PersonNameSchema = z
  .string()
  .trim()
  .min(1, 'Enter a name')
  .max(LIMITS.nameMaxLength, `Keep it to ${LIMITS.nameMaxLength} characters or fewer`)

export const GenderSchema = z.enum(GENDERS)

/** A past calendar day, not before 1900, giving an age of at least 13 (FR-074a). */
export const BirthdateSchema = z
  .string()
  .refine(isCalendarDay, 'Enter a real date')
  .refine((text) => Number(text.slice(0, 4)) >= LIMITS.birthYearMin, 'Enter a year from 1900 on')
  .refine((text) => text <= todayText(), 'A birthdate cannot be in the future')
  .refine(
    (text) => ageOn(text, todayText()) >= LIMITS.minimumAge,
    `You must be at least ${LIMITS.minimumAge} years old`,
  )

/** The personal details shown in Personal Info, with when gender and birthdate can change again. */
export const ProfileSchema = z.object({
  firstName: z.string().nullable(),
  lastName: z.string().nullable(),
  gender: GenderSchema.nullable(),
  birthdate: z.string().nullable(),
  genderLockedUntil: z.iso.datetime().nullable(),
  birthdateLockedUntil: z.iso.datetime().nullable(),
})
export type Profile = z.infer<typeof ProfileSchema>

/** PATCH /v1/me/profile: any of the details, each optional (FR-074a). */
export const ProfileUpdateSchema = z.object({
  firstName: PersonNameSchema.optional(),
  lastName: PersonNameSchema.optional(),
  name: PersonNameSchema.optional(),
  gender: GenderSchema.optional(),
  birthdate: BirthdateSchema.optional(),
})
export type ProfileUpdate = z.infer<typeof ProfileUpdateSchema>

/** The details the sign-up form sends with the email and password (FR-072a, FR-072b). */
export const SignUpDetailsSchema = z.object({
  firstName: PersonNameSchema,
  lastName: PersonNameSchema,
  gender: GenderSchema,
  birthdate: BirthdateSchema,
  acceptTerms: z.literal(true, 'Agree to the Terms and Conditions and the Privacy Policy'),
})

export const MeSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.email(),
  role: z.enum(ROLES),
  suggestions: z.object({
    pending: z.number().int().min(0),
    /** 5 for regular users, null for admins. */
    limit: z.number().int().nullable(),
  }),
  profile: ProfileSchema,
})
export type Me = z.infer<typeof MeSchema>
