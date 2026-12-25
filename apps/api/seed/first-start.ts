// Run by the `setup` service in docker-compose.yml on every start, after the migrations. It loads the sample
// data only when the database has no accounts yet: on the first start, and on the first start after a reset.
// Later starts keep whatever the developer has done (FR-078).

export type FirstStartDeps = {
  countAccounts: () => Promise<number>
  seed: () => Promise<void>
}

export async function seedIfEmpty(deps: FirstStartDeps): Promise<'seeded' | 'kept'> {
  if ((await deps.countAccounts()) > 0) return 'kept'
  await deps.seed()
  return 'seeded'
}

const isMain =
  process.argv[1] !== undefined && import.meta.url.endsWith(process.argv[1].split('/').pop() ?? '')
if (isMain && !process.env.VITEST) {
  // Imported here, not at the top, so the unit test of seedIfEmpty does not open a database connection.
  const { sql } = await import('../src/db/client')
  const { runSeed, SEED_PASSWORD } = await import('./seed')
  const result = await seedIfEmpty({
    countAccounts: async () => {
      const rows = await sql<{ n: number }[]>`select count(*)::int as n from "user"`
      return rows[0]?.n ?? 0
    },
    seed: runSeed,
  })
  console.log(
    result === 'seeded'
      ? `Loaded the sample data. Password for every sample account: ${SEED_PASSWORD}`
      : 'The database already has accounts, so the sample data was not loaded again.',
  )
  await sql.end()
}
