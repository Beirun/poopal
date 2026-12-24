// The sample data from `pnpm env:reset` (FR-078).
import { describe, expect, test } from 'vitest'
import { SEED_LOCATIONS } from '../../seed/locations'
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

describe('seeded toilet locations (data-model.md toilet_location.status, toilet_location.address_text, toilet_location.geom)', () => {
  test('are approved, close to the test position, and not duplicated by a second run', async () => {
    await runSeed()
    await runSeed()
    const ids = SEED_LOCATIONS.map((location) => location.id)
    const rows = await sql`select id, status, address_text,
        ST_Distance(geom, ST_SetSRID(ST_MakePoint(120.9842, 14.5995), 4326)::geography) as meters
      from toilet_location where id in ${sql(ids)}`
    expect(rows).toHaveLength(SEED_LOCATIONS.length)
    expect(SEED_LOCATIONS.length).toBeGreaterThanOrEqual(6)
    for (const row of rows) {
      expect(row.status).toBe('approved')
      expect(String(row.address_text).length).toBeGreaterThan(0)
      expect(Number(row.meters)).toBeLessThan(3000)
    }
  })

  test('include a toilet with a bidet, a floor number, and a nearby note, and one with none of them', async () => {
    expect(SEED_LOCATIONS.some((l) => l.hasBidet && l.floorNumber !== null && l.nearby)).toBe(true)
    expect(SEED_LOCATIONS.some((l) => !l.hasBidet && l.floorNumber === null && !l.nearby)).toBe(
      true,
    )
  })
})
