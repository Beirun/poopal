import { describe, expect, test } from 'vitest'
import { fixedClock, systemClock } from '../../src/lib/clock'
import { loadConfig } from '../../src/lib/config'
import { AppError, errorBody, statusFor } from '../../src/lib/errors'

describe('loadConfig', () => {
  test('has development defaults that match docker-compose.yml', () => {
    const config = loadConfig({})
    expect(config.port).toBe(8787)
    expect(config.databaseUrl).toBe('postgres://poopal:poopal@localhost:5433/poopal')
    expect(config.allowedOrigins).toContain('tauri://localhost')
    expect(config.s3.publicEndpoint).toBe(config.s3.endpoint)
  })

  test('reads overrides and splits the origin list', () => {
    const config = loadConfig({
      PORT: '9000',
      ALLOWED_ORIGINS: 'http://a.test, http://b.test',
      S3_PUBLIC_ENDPOINT: 'http://10.0.2.2:9000',
    })
    expect(config.port).toBe(9000)
    expect(config.allowedOrigins).toEqual(['http://a.test', 'http://b.test'])
    expect(config.s3.publicEndpoint).toBe('http://10.0.2.2:9000')
  })

  test('refuses the development secret in production', () => {
    expect(() => loadConfig({ NODE_ENV: 'production' })).toThrow()
    expect(() => loadConfig({ NODE_ENV: 'production', AUTH_SECRET: 'x'.repeat(32) })).not.toThrow()
  })
})

describe('errors', () => {
  test('each code maps to the status in contracts/openapi.yaml', () => {
    expect(statusFor('unauthenticated')).toBe(401)
    expect(statusFor('forbidden')).toBe(403)
    expect(statusFor('not_found')).toBe(404)
    expect(statusFor('validation_failed')).toBe(422)
    expect(statusFor('suggestion_limit_reached')).toBe(409)
    expect(statusFor('already_decided')).toBe(409)
    expect(statusFor('search_unavailable')).toBe(503)
  })

  test('AppError carries a code and renders the API error body', () => {
    const error = new AppError('already_decided', 'Someone else decided first')
    expect(error.status).toBe(409)
    expect(errorBody(error)).toEqual({
      code: 'already_decided',
      message: 'Someone else decided first',
    })
  })
})

describe('clock', () => {
  test('the fixed clock only moves when told to', () => {
    const clock = fixedClock(new Date('2026-12-24T10:00:00Z'))
    expect(clock.now().toISOString()).toBe('2026-12-24T10:00:00.000Z')
    clock.advance(60_000)
    expect(clock.now().toISOString()).toBe('2026-12-24T10:01:00.000Z')
  })

  test('the system clock follows real time', () => {
    expect(Math.abs(systemClock.now().getTime() - Date.now())).toBeLessThan(1000)
  })
})
