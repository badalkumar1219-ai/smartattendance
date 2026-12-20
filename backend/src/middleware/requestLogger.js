import crypto from 'crypto'
import { logger } from '../utils/logger.js'

/**
 * Attaches a unique X-Request-Id and logs request completion metrics.
 */
export function requestLogger(req, res, next) {
  const requestId = req.headers['x-request-id'] || crypto.randomUUID().slice(0, 8)
  req.id = requestId
  res.setHeader('X-Request-Id', requestId)

  const startNs = process.hrtime.bigint()

  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - startNs) / 1e6
    logger.info('HTTP request completed', {
      requestId,
      method: req.method,
      path: req.originalUrl,
      statusCode: res.statusCode,
      durationMs: Number(durationMs.toFixed(2)),
    })
  })

  next()
}
