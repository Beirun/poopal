import { z } from 'zod'

export const ERROR_CODES = [
  'unauthenticated',
  'forbidden',
  'not_found',
  'validation_failed',
  'suggestion_limit_reached',
  'already_decided',
  'field_locked',
  'search_unavailable',
] as const
export type ErrorCode = (typeof ERROR_CODES)[number]

export const ErrorSchema = z.object({
  code: z.enum(ERROR_CODES),
  message: z.string(),
  details: z.record(z.string(), z.unknown()).optional(),
})
export type ApiError = z.infer<typeof ErrorSchema>
