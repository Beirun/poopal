import { z } from 'zod'
import { ROLES } from '../enums'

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
})
export type Me = z.infer<typeof MeSchema>
