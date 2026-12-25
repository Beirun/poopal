// The mailer signs in to the SMTP server and sends from a verified address (T188), as Resend and every other
// real provider require (launch-decisions.md decision 4). Mailpit in development needs neither.
import { describe, expect, test } from 'vitest'
import { transportOptions } from '../../src/auth/mailer'

describe('the SMTP connection', () => {
  test('development talks to Mailpit with no sign-in and no TLS', () => {
    expect(transportOptions({ host: 'mailpit', port: 1025 })).toEqual({
      host: 'mailpit',
      port: 1025,
      secure: false,
    })
  })

  test('signs in when a user and password are set', () => {
    expect(
      transportOptions({ host: 'smtp.resend.com', port: 587, user: 'resend', password: 're_key' }),
    ).toEqual({
      host: 'smtp.resend.com',
      port: 587,
      secure: false,
      auth: { user: 'resend', pass: 're_key' },
    })
  })

  test('port 465 opens with TLS, and the setting can say so on any port', () => {
    expect(transportOptions({ host: 'smtp.resend.com', port: 465 }).secure).toBe(true)
    expect(transportOptions({ host: 'smtp.resend.com', port: 2465, secure: true }).secure).toBe(
      true,
    )
    expect(transportOptions({ host: 'smtp.resend.com', port: 465, secure: false }).secure).toBe(
      false,
    )
  })
})
