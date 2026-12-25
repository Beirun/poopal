// The setup service seeds only an empty database, so later starts keep the developer's data (FR-078).
import { describe, expect, test, vi } from 'vitest'
import { seedIfEmpty } from '../../seed/first-start'

describe('seedIfEmpty', () => {
  test('loads the sample data when the database has no accounts', async () => {
    const seed = vi.fn(async () => {})
    expect(await seedIfEmpty({ countAccounts: async () => 0, seed })).toBe('seeded')
    expect(seed).toHaveBeenCalledOnce()
  })

  test('leaves a database that already has accounts alone', async () => {
    const seed = vi.fn(async () => {})
    expect(await seedIfEmpty({ countAccounts: async () => 4, seed })).toBe('kept')
    expect(seed).not.toHaveBeenCalled()
  })

  test('a failed count stops the setup instead of seeding over unknown data', async () => {
    const seed = vi.fn(async () => {})
    await expect(
      seedIfEmpty({ countAccounts: async () => Promise.reject(new Error('no table')), seed }),
    ).rejects.toThrow('no table')
    expect(seed).not.toHaveBeenCalled()
  })
})
