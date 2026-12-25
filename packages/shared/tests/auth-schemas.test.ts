import { describe, expect, test } from 'vitest'
import { SignInSchema, SignUpSchema } from '../src/index'

describe('SignInSchema', () => {
  test('needs a valid email and a password', () => {
    expect(SignInSchema.safeParse({ email: 'a@b.test', password: 'whatever' }).success).toBe(true)
    expect(SignInSchema.safeParse({ email: 'nope', password: 'whatever' }).success).toBe(false)
    expect(SignInSchema.safeParse({ email: 'a@b.test', password: '' }).success).toBe(false)
  })
})

describe('SignUpSchema (FR-072)', () => {
  const valid = { name: 'Sam', email: 'sam@poopal.test', password: 'password-123' }

  test('accepts a name up to 60 characters and a password of 8 to 128', () => {
    expect(SignUpSchema.safeParse(valid).success).toBe(true)
    expect(SignUpSchema.safeParse({ ...valid, name: 'x'.repeat(60) }).success).toBe(true)
    expect(SignUpSchema.safeParse({ ...valid, password: 'x'.repeat(128) }).success).toBe(true)
  })

  test('rejects an empty or too long name and a short or too long password', () => {
    expect(SignUpSchema.safeParse({ ...valid, name: '  ' }).success).toBe(false)
    expect(SignUpSchema.safeParse({ ...valid, name: 'x'.repeat(61) }).success).toBe(false)
    expect(SignUpSchema.safeParse({ ...valid, password: 'short' }).success).toBe(false)
    expect(SignUpSchema.safeParse({ ...valid, password: 'x'.repeat(129) }).success).toBe(false)
  })
})
