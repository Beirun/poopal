import { serve } from '@hono/node-server'
import { buildApp } from './app'
import { config } from './lib/config'
import { logger } from './lib/logger'

const app = buildApp()

serve({ fetch: app.fetch, port: config.port }, (info) => {
  logger.info(`API listening on http://localhost:${info.port}`)
})
