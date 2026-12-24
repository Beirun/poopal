import Database from '@tauri-apps/plugin-sql'
import type { SqlExecutor } from './executor'

/** Runs SQL through the Tauri SQL plugin. The file lives in the app's config directory. */
export function createTauriExecutor(path = 'sqlite:poopal.db'): SqlExecutor {
  let database: Promise<Database> | null = null
  const open = () => (database ??= Database.load(path))

  return {
    async execute(sql, params = []) {
      const result = await (await open()).execute(sql, [...params])
      return { rowsAffected: result.rowsAffected }
    },
    async select<T>(sql: string, params: readonly (string | number | null)[] = []) {
      return (await open()).select<T[]>(sql, [...params])
    },
  }
}
