// Applies the migrations once before the integration tests. The services come from `pnpm env:up`.
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { drizzle } from 'drizzle-orm/postgres-js'
import { migrate } from 'drizzle-orm/postgres-js/migrator'
import postgres from 'postgres'

export default async function setup() {
  const folder = fileURLToPath(new URL('../drizzle', import.meta.url))
  if (!existsSync(folder)) return
  const sql = postgres(
    process.env.DATABASE_URL ?? 'postgres://poopal:poopal@localhost:5433/poopal',
    { max: 1 },
  )
  try {
    await migrate(drizzle(sql), { migrationsFolder: folder })
  } finally {
    await sql.end()
  }
}
