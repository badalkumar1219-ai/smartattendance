import { env } from './config/env.js'
import { createApp } from './app.js'
import { logger } from './utils/logger.js'

const app = createApp()

const server = app.listen(env.port, () => {
  logger.info(`Smart Attendance API listening on port ${env.port}`, {
    env: env.nodeEnv,
    awsEnabled: env.aws.enabled,
  })
})

function shutdown(signal) {
  logger.info(`${signal} received, shutting down gracefully`)
  server.close(() => {
    logger.info('HTTP server closed')
    process.exit(0)
  })
}

process.on('SIGINT', () => shutdown('SIGINT'))
process.on('SIGTERM', () => shutdown('SIGTERM'))
