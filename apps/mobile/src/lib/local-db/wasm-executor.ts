import sqlite3InitModule from '@sqlite.org/sqlite-wasm'
import type { SqlExecutor } from './executor'

type Sqlite3 = Awaited<ReturnType<typeof sqlite3InitModule>>
let loading: Promise<Sqlite3> | null = null
const loadModule = () =>
  (loading ??= sqlite3InitModule(
    // @ts-expect-error the package typings omit the options argument that silences its logging
    { print: () => {}, printErr: () => {} },
  ))

/**
 * SQLite compiled to WebAssembly. `memory` starts empty every time (tests). `local` keeps the data in
 * the browser's localStorage so it survives a reload (the browser build and the Playwright tests).
 */
export async function createWasmExecutor(options: {
  storage: 'memory' | 'local'
}): Promise<SqlExecutor> {
  const sqlite3 = await loadModule()
  const db =
    options.storage === 'local'
      ? new sqlite3.oo1.JsStorageDb('local')
      : new sqlite3.oo1.DB(':memory:', 'c')

  return {
    async execute(sql, params = []) {
      db.exec({ sql, bind: [...params] })
      return { rowsAffected: db.changes() }
    },
    async select<T>(sql: string, params: readonly (string | number | null)[] = []) {
      return db.exec({
        sql,
        bind: [...params],
        rowMode: 'object',
        returnValue: 'resultRows',
      }) as T[]
    },
  }
}
