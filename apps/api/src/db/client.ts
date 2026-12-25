import { drizzle } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { config } from '../lib/config'
import * as schema from './schema'

/** The raw postgres.js client. Used for LISTEN and NOTIFY and for tests. */
export const sql = postgres(config.databaseUrl, { max: 20, onnotice: () => {} })

export const db = drizzle(sql, { schema })
export type Db = typeof db
