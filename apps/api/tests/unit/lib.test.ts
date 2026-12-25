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
    expect(config.geocoder).toEqual({
      url: 'https://nominatim.openstreetmap.org',
      key: undefined,
      userAgent: expect.stringMatching(/^Poopal\//),
    })
  })

  test('reads the SMTP sign-in and the sender address (T188)', () => {
    const dev = loadConfig({})
    expect(dev.smtp).toEqual({ host: 'localhost', port: 1025 })
    expect(dev.mailFrom).toBe('Poopal <no-reply@poopal.test>')
    const config = loadConfig({
      SMTP_HOST: 'smtp.resend.com',
      SMTP_PORT: '465',
      SMTP_USER: 'resend',
      SMTP_PASSWORD: 're_key',
      SMTP_SECURE: 'true',
      MAIL_FROM: 'Poopal <no-reply@mail.example.com>',
    })
    expect(config.smtp).toEqual({
      host: 'smtp.resend.com',
      port: 465,
      user: 'resend',
      password: 're_key',
      secure: true,
    })
    expect(config.mailFrom).toBe('Poopal <no-reply@mail.example.com>')
  })

  test('reads the geocoder address and key (T186)', () => {
    const config = loadConfig({
      GEOCODER_URL: 'https://us1.locationiq.com/v1',
      GEOCODER_KEY: 'pk.test-key',
    })
    expect(config.geocoder.url).toBe('https://us1.locationiq.com/v1')
    expect(config.geocoder.key).toBe('pk.test-key')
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

  const production = {
    NODE_ENV: 'production',
    AUTH_SECRET: 'x'.repeat(32),
    DATABASE_URL: 'postgres://app:strong@db.internal:5432/poopal',
    S3_ACCESS_KEY: 'prod-access-key',
    S3_SECRET_KEY: 'prod-secret-key-with-length',
    GEOCODER_URL: 'https://us1.locationiq.com/v1',
    SMTP_HOST: 'smtp.resend.com',
    MAIL_FROM: 'Poopal <no-reply@mail.example.com>',
  }

  test('refuses the development secret in production', () => {
    expect(() => loadConfig({ NODE_ENV: 'production' })).toThrow()
    expect(() => loadConfig({ ...production, AUTH_SECRET: 'short' })).toThrow()
    expect(() => loadConfig(production)).not.toThrow()
  })

  test('refuses the development database and storage keys in production', () => {
    for (const key of ['DATABASE_URL', 'S3_ACCESS_KEY', 'S3_SECRET_KEY'] as const) {
      const without = { ...production } as Record<string, string | undefined>
      delete without[key]
      expect(() => loadConfig(without), key).toThrow(new RegExp(key))
    }
    expect(() => loadConfig({ ...production, S3_ACCESS_KEY: 'poopaladmin' })).toThrow(
      /S3_ACCESS_KEY/,
    )
    expect(() => loadConfig({ ...production, S3_SECRET_KEY: 'poopaladmin123' })).toThrow(
      /S3_SECRET_KEY/,
    )
  })

  // The public Nominatim service's rules do not allow an app's traffic (launch-decisions.md, 2).
  test('refuses the public Nominatim service in production', () => {
    const without = { ...production } as Record<string, string | undefined>
    delete without.GEOCODER_URL
    expect(() => loadConfig(without)).toThrow(/GEOCODER_URL/)
    expect(() =>
      loadConfig({ ...production, GEOCODER_URL: 'https://nominatim.openstreetmap.org/' }),
    ).toThrow(/GEOCODER_URL/)
  })

  // Reset emails from a made-up domain, or to a mail server on the same machine, never arrive (T188).
  test('refuses the development mail server and sender in production', () => {
    for (const key of ['SMTP_HOST', 'MAIL_FROM'] as const) {
      const without = { ...production } as Record<string, string | undefined>
      delete without[key]
      expect(() => loadConfig(without), key).toThrow(new RegExp(key))
    }
    expect(() => loadConfig({ ...production, MAIL_FROM: 'Someone <someone@poopal.test>' })).toThrow(
      /MAIL_FROM/,
    )
  })

  test('development keeps working with the defaults', () => {
    expect(() => loadConfig({ NODE_ENV: 'development' })).not.toThrow()
    expect(() => loadConfig({})).not.toThrow()
  })

  test('rate limits follow production unless told otherwise', () => {
    expect(loadConfig({}).rateLimit.enabled).toBe(false)
    expect(loadConfig(production).rateLimit.enabled).toBe(true)
    expect(loadConfig({ RATE_LIMIT: 'on' }).rateLimit.enabled).toBe(true)
    expect(loadConfig({ ...production, RATE_LIMIT: 'off' }).rateLimit.enabled).toBe(false)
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
