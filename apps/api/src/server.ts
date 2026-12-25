import { serve } from '@hono/node-server'
import { buildApp } from './app'
import { db } from './db/client'
import { createJobRunner, defaultJobs } from './jobs'
import { config } from './lib/config'
import { logger } from './lib/logger'

const app = buildApp()
createJobRunner(defaultJobs(db)).start()

serve({ fetch: app.fetch, port: config.port }, (info) => {
  logger.info(`API listening on http://localhost:${info.port}`)
})
