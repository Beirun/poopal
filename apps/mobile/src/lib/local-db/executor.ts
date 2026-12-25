// The only thing the app needs from a SQLite database. The same SQL runs on the device (through the
// Tauri SQL plugin) and in tests and the browser build (through SQLite compiled to WebAssembly).
export type SqlValue = string | number | null

export interface ExecuteResult {
  rowsAffected: number
}

export interface SqlExecutor {
  execute(sql: string, params?: readonly SqlValue[]): Promise<ExecuteResult>
  select<T = Record<string, unknown>>(sql: string, params?: readonly SqlValue[]): Promise<T[]>
}
