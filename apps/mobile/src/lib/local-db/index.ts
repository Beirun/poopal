import { isTauri } from '../platform'
import type { SqlExecutor } from './executor'
import { migrate } from './migrations'
import { createTauriExecutor } from './tauri-executor'
import { createWasmExecutor } from './wasm-executor'

export type { SqlExecutor, SqlValue } from './executor'

/** The right executor for where the app runs: the Tauri plugin on a device, WebAssembly elsewhere. */
export async function createExecutor(): Promise<SqlExecutor> {
  if (isTauri()) return createTauriExecutor()
  return createWasmExecutor({ storage: typeof localStorage === 'undefined' ? 'memory' : 'local' })
}

let opened: Promise<SqlExecutor> | null = null

/** Opens the database once and makes sure the tables exist. */
export function openLocalDb(): Promise<SqlExecutor> {
  opened ??= createExecutor().then(async (executor) => {
    await migrate(executor)
    return executor
  })
  return opened
}

/** Tests hand in a ready database, or null to forget it. */
export function setLocalDb(db: SqlExecutor | null) {
  opened = db ? Promise.resolve(db) : null
}
