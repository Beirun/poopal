import { pino } from 'pino'
import { config } from './config'

const quiet = process.env.VITEST !== undefined || config.nodeEnv === 'test'

export const logger = pino({ level: config.logLevel ?? (quiet ? 'silent' : 'info') })
