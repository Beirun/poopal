import { ERROR_CODES, type ApiError, type ErrorCode } from '@poopal/shared'

const STATUS: Record<ErrorCode, 401 | 403 | 404 | 409 | 422 | 503> = {
  unauthenticated: 401,
  forbidden: 403,
  not_found: 404,
  validation_failed: 422,
  suggestion_limit_reached: 409,
  already_decided: 409,
  field_locked: 409,
  search_unavailable: 503,
}

export const statusFor = (code: ErrorCode) => STATUS[code]

/** An expected failure with a stable code that the app and the tests can match on. */
export class AppError extends Error {
  readonly status: ReturnType<typeof statusFor>

  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message)
    this.name = 'AppError'
    this.status = statusFor(code)
  }
}

export const errorBody = (error: AppError): ApiError => ({
  code: error.code,
  message: error.message,
  ...(error.details ? { details: error.details } : {}),
})

export const isErrorCode = (value: string): value is ErrorCode =>
  (ERROR_CODES as readonly string[]).includes(value)
