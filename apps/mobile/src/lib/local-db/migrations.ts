import init from './migrations/001_init.sql?raw'
import type { SqlExecutor } from './executor'

export interface Migration {
  version: number
  name: string
  sql: string
}

export const MIGRATIONS: Migration[] = [{ version: 1, name: 'init', sql: init }]

/** Splits a migration file into single statements. Comment lines are dropped. */
export function splitStatements(sql: string): string[] {
  return sql
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n')
    .split(/;\s*(?:\n|$)/)
    .map((statement) => statement.trim())
    .filter(Boolean)
}

/** Applies the migrations that have not run yet, in order. Running it again changes nothing. */
export async function migrate(db: SqlExecutor): Promise<void> {
  await db.execute(
    'create table if not exists schema_migrations (version integer primary key, name text not null, applied_at text not null)',
  )
  const applied = new Set(
    (await db.select<{ version: number }>('select version from schema_migrations')).map(
      (r) => r.version,
    ),
  )
  for (const migration of MIGRATIONS) {
    if (applied.has(migration.version)) continue
    for (const statement of splitStatements(migration.sql)) await db.execute(statement)
    await db.execute('insert into schema_migrations (version, name, applied_at) values (?, ?, ?)', [
      migration.version,
      migration.name,
      new Date().toISOString(),
    ])
  }
}
