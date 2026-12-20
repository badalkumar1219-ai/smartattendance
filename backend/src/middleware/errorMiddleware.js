import { env } from '../config/env.js'
import { AppError, NotFoundError } from '../utils/AppError.js'
import { logger } from '../utils/logger.js'

/**
 * Handles requests to undefined API routes.
 */
export function notFoundHandler(req, res, next) {
  next(new NotFoundError(`Route ${req.method} ${req.originalUrl} not found`, 'ROUTE_NOT_FOUND'))
}

/**
 * Centralized Express error-handling middleware.
 * Normalizes operational errors, malformed JSON, and unexpected exceptions.
 */
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  let statusCode = err.statusCode || 500
  let code = err.code || 'INTERNAL_ERROR'
  let message = err.message || 'An unexpected error occurred'
  let details = err.details || null

  // Handle malformed JSON request bodies from express.json()
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    statusCode = 400
    code = 'INVALID_JSON'
    message = 'Malformed JSON payload in request body'
    details = null
  }

  // Handle unexpected non-operational errors
  const isOperational = err instanceof AppError || statusCode < 500
  if (!isOperational) {
    logger.error('Unhandled server error', {
      requestId: req.id,
      method: req.method,
      path: req.originalUrl,
      error: err.message,
      stack: err.stack,
    })
    if (env.nodeEnv === 'production') {
      message = 'Internal server error'
    }
  } else if (statusCode >= 400 && env.nodeEnv !== 'test') {
    logger.warn('Operational request error', {
      requestId: req.id,
      statusCode,
      code,
      path: req.originalUrl,
      message,
    })
  }

  const response = {
    success: false,
    error: {
      code,
      message,
      ...(details ? { details } : {}),
      ...(req.id ? { requestId: req.id } : {}),
      ...(env.nodeEnv === 'development' && !isOperational ? { stack: err.stack } : {}),
    },
  }

  res.status(statusCode).json(response)
}
