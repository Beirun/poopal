// The sample data from `pnpm env:reset` (FR-078).
import { describe, expect, test } from 'vitest'
import { runSeed, SEED_PASSWORD, SEED_USERS } from '../../seed/seed'
import { buildApp } from '../../src/app'
import { sql } from '../../src/db/client'
import { call, json } from '../helpers'

describe('seed', () => {
  test('creates the test accounts, with one admin, and can be run twice', async () => {
    await runSeed()
    await runSeed()
    for (const account of SEED_USERS) {
      const rows = await sql`select role from "user" where email = ${account.email}`
      expect(rows).toHaveLength(1)
      expect(rows[0]?.role).toBe(account.role)
    }
    expect(SEED_USERS.filter((account) => account.role === 'admin')).toHaveLength(1)
  })

  test('the seeded accounts can sign in with the documented password', async () => {
    await runSeed()
    const app = buildApp()
    for (const account of SEED_USERS) {
      const res = await call(
        app,
        '/api/auth/sign-in/email',
        json({ email: account.email, password: SEED_PASSWORD }),
      )
      expect(res.status, account.email).toBe(200)
    }
  })
})
