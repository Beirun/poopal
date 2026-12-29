// Personal details: required at sign-up with the policy agreement, shown by /v1/me, and changed through
// PATCH /v1/me/profile with a 60-day lock on gender and birthdate (US9 scenarios 19 to 25; FR-072a, FR-072b,
// FR-074a to FR-074c; data-model.md user.first_name, user.last_name, user.gender, user.birthdate,
// user.gender_changed_at, user.birthdate_changed_at, user.terms_accepted_at).
import { describe, expect, test } from 'vitest'
import { buildApp } from '../../src/app'
import { sql } from '../../src/db/client'
import { violations } from '../contract/support'
import { bearer, call, json, rand, signUp, SIGN_UP_DETAILS } from '../helpers'

const app = buildApp()

const signUpWith = (over: Record<string, unknown>) =>
  call(
    app,
    '/api/auth/sign-up/email',
    json({
      email: `p-${rand()}@poopal.test`,
      password: 'poopal-test-1234',
      name: 'Display',
      ...SIGN_UP_DETAILS,
      ...over,
    }),
  )

const me = async (token: string | null) =>
  (await (await call(app, '/v1/me', { headers: bearer(token) })).json()) as {
    profile: {
      firstName: string | null
      lastName: string | null
      gender: string | null
      birthdate: string | null
      genderLockedUntil: string | null
      birthdateLockedUntil: string | null
    }
    name: string
  }

const patch = (token: string | null, body: unknown) =>
  call(app, '/v1/me/profile', {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', ...bearer(token) },
    body: JSON.stringify(body),
  })

const yearsAgo = (years: number, days = 0) => {
  const d = new Date()
  d.setFullYear(d.getFullYear() - years)
  d.setDate(d.getDate() - days)
  return d.toISOString().slice(0, 10)
}

describe('signing up (FR-072a, FR-072b)', () => {
  test('with every detail and the agreement, the account keeps them and the time of the agreement', async () => {
    const email = `p-${rand()}@poopal.test`
    const res = await call(
      app,
      '/api/auth/sign-up/email',
      json({ email, password: 'poopal-test-1234', name: 'Sam', ...SIGN_UP_DETAILS }),
    )
    expect(res.status).toBe(200)
    const [row] = await sql`select first_name, last_name, gender, birthdate::text as birthdate,
        terms_accepted_at, gender_changed_at, birthdate_changed_at
      from "user" where email = ${email}`
    expect(row).toMatchObject({
      first_name: 'Test',
      last_name: 'User',
      gender: 'female',
      birthdate: '1995-05-17',
      gender_changed_at: null,
      birthdate_changed_at: null,
    })
    expect(row!.terms_accepted_at).not.toBeNull()
  })

  test.each([
    ['without agreeing to the policies', { acceptTerms: false }],
    ['with no agreement at all', { acceptTerms: undefined }],
    ['without a first name', { firstName: '  ' }],
    ['without a last name', { lastName: undefined }],
    ['with a name over 50 characters', { firstName: 'x'.repeat(51) }],
    ['without a gender', { gender: undefined }],
    ['with a gender that is not offered', { gender: 'other' }],
    ['without a birthdate', { birthdate: undefined }],
    ['with a birthdate in the future', { birthdate: yearsAgo(-1) }],
    ['with a birthdate before 1900', { birthdate: '1899-12-31' }],
    ['when younger than 13', { birthdate: yearsAgo(12, 300) }],
    ['with a birthdate that is not a date', { birthdate: '2001-02-30' }],
  ])('is refused %s, and no account is made', async (_label, over) => {
    const email = `p-${rand()}@poopal.test`
    const res = await call(
      app,
      '/api/auth/sign-up/email',
      json({ email, password: 'poopal-test-1234', name: 'Sam', ...SIGN_UP_DETAILS, ...over }),
    )
    expect(res.status).toBeGreaterThanOrEqual(400)
    expect(res.status).toBeLessThan(500)
    expect(await sql`select 1 from "user" where email = ${email}`).toHaveLength(0)
  })

  test('exactly 13 today is old enough', async () => {
    expect((await signUpWith({ birthdate: yearsAgo(13) })).status).toBe(200)
  })

  test('the names are trimmed', async () => {
    const res = await signUpWith({ firstName: '  Ana ', lastName: ' Cruz  ' })
    expect(res.status).toBe(200)
    const token = res.headers.get('set-auth-token')
    expect((await me(token)).profile).toMatchObject({ firstName: 'Ana', lastName: 'Cruz' })
  })
})

describe('GET /v1/me (US9 scenario 19)', () => {
  test('includes the personal details, with neither field locked after sign-up', async () => {
    const { token } = await signUp(app)
    const res = await call(app, '/v1/me', { headers: bearer(token) })
    const body = await res.json()
    expect(violations('GET', '/v1/me', 200, body)).toBeNull()
    expect(body.profile).toEqual({
      firstName: 'Test',
      lastName: 'User',
      gender: 'female',
      birthdate: '1995-05-17',
      genderLockedUntil: null,
      birthdateLockedUntil: null,
    })
  })
})

describe('PATCH /v1/me/profile (FR-074a to FR-074c)', () => {
  test('needs a signed-in user', async () => {
    expect((await patch(null, { firstName: 'X' })).status).toBe(401)
  })

  test('changes the names and the display name, which never lock', async () => {
    const { token } = await signUp(app)
    for (const name of ['Ana', 'Bea']) {
      const res = await patch(token, { firstName: name, lastName: 'Lim', name: `${name} L.` })
      expect(res.status).toBe(200)
      expect(violations('PATCH', '/v1/me/profile', 200, await res.json())).toBeNull()
    }
    const after = await me(token)
    expect(after.profile).toMatchObject({ firstName: 'Bea', lastName: 'Lim' })
    expect(after.name).toBe('Bea L.')
  })

  test('the first gender change works at once, and a second within 60 days is refused with the date', async () => {
    const { token } = await signUp(app)
    const first = await patch(token, { gender: 'male' })
    expect(first.status).toBe(200)
    const body = (await first.json()) as { genderLockedUntil: string | null; gender: string }
    expect(body.gender).toBe('male')
    const until = new Date(body.genderLockedUntil!)
    const days = (until.getTime() - Date.now()) / 86_400_000
    expect(days).toBeGreaterThan(59.9)
    expect(days).toBeLessThanOrEqual(60)

    const second = await patch(token, { gender: 'unspecified' })
    expect(second.status).toBe(409)
    const error = (await second.json()) as {
      code: string
      details: { field: string; until: string }
    }
    expect(violations('PATCH', '/v1/me/profile', 409, error)).toBeNull()
    expect(error.code).toBe('field_locked')
    expect(error.details).toMatchObject({ field: 'gender', until: body.genderLockedUntil })
    expect((await me(token)).profile.gender).toBe('male')
  })

  test('sending the same gender again is not a change and starts no lock', async () => {
    const { token } = await signUp(app)
    expect((await patch(token, { gender: 'female' })).status).toBe(200)
    expect((await me(token)).profile.genderLockedUntil).toBeNull()
  })

  test('birthdate locks on its own, apart from gender', async () => {
    const { token } = await signUp(app)
    expect((await patch(token, { birthdate: '1990-01-01' })).status).toBe(200)
    expect((await patch(token, { birthdate: '1991-01-01' })).status).toBe(409)
    expect((await patch(token, { gender: 'male' })).status).toBe(200)
    const profile = (await me(token)).profile
    expect(profile.birthdate).toBe('1990-01-01')
    expect(profile.birthdateLockedUntil).not.toBeNull()
  })

  test('a refused change in one request changes nothing else in it', async () => {
    const { token } = await signUp(app)
    await patch(token, { gender: 'male' })
    expect((await patch(token, { firstName: 'Zed', gender: 'female' })).status).toBe(409)
    expect((await me(token)).profile.firstName).toBe('Test')
  })

  test('after 60 days the field can be changed again', async () => {
    const { token, user } = await signUp(app)
    await patch(token, { gender: 'male' })
    await sql`update "user" set gender_changed_at = now() - interval '61 days' where id = ${user!.id}`
    expect((await patch(token, { gender: 'unspecified' })).status).toBe(200)
  })

  test.each([
    [{ firstName: '' }],
    [{ lastName: 'x'.repeat(51) }],
    [{ gender: 'other' }],
    [{ birthdate: '1899-01-01' }],
    [{ birthdate: '3000-01-01' }],
    [{ name: '   ' }],
  ])('refuses %o with a validation error', async (body) => {
    const { token } = await signUp(app)
    const res = await patch(token, body)
    expect(res.status).toBe(422)
  })

  test('the sign-in system’s own update route cannot be used to get around the lock', async () => {
    const { token } = await signUp(app)
    await patch(token, { gender: 'male' })
    const res = await call(
      app,
      '/api/auth/update-user',
      json({ gender: 'unspecified', birthdate: '1980-01-01' }, bearer(token)),
    )
    expect(res.status).toBeGreaterThanOrEqual(400)
    expect((await me(token)).profile).toMatchObject({ gender: 'male', birthdate: '1995-05-17' })
  })
})
