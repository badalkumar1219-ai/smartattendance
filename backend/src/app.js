import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import morgan from 'morgan'
import { env } from './config/env.js'
import { getAppMode } from './models/store.js'
import apiRoutes from './routes/index.js'
import { requestLogger } from './middleware/requestLogger.js'
import { notFoundHandler, errorHandler } from './middleware/errorMiddleware.js'

export function createApp() {
  const app = express()
  app.set('trust proxy', 1)

  const allowedOrigins = env.corsOrigin
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean)

  const isOriginAllowed = (origin) => {
    if (!origin) return true
    const normalized = origin.replace(/\/+$/, '')
    return allowedOrigins.some((pattern) => {
      if (pattern === '*' || pattern === normalized) return true
      if (pattern.includes('*')) {
        const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^.]+')
        return new RegExp(`^${escaped}$`).test(normalized)
      }
      return false
    })
  }

  // Security & CORS
  app.use(helmet())
  app.use(
    cors({
      origin(origin, callback) {
        if (isOriginAllowed(origin)) {
          return callback(null, true)
        }
        return callback(null, false)
      },
      credentials: true,
    })
  )

  // Body parsing
  app.use(express.json({ limit: '5mb' }))
  app.use(express.urlencoded({ extended: true }))

  // Logging & mode header
  app.use((req, res, next) => {
    res.setHeader('X-App-Mode', getAppMode())
    next()
  })
  app.use(requestLogger)
  if (env.nodeEnv === 'development') {
    app.use(morgan('dev'))
  }

  // Root & lightweight health check for EC2/Nginx/ALB
  app.get('/health', (req, res) => {
    res.status(200).json({
      success: true,
      status: 'ok',
      mode: getAppMode(),
      awsEnabled: env.aws.enabled,
      region: env.aws.region,
      timestamp: new Date().toISOString(),
    })
  })

  app.get('/', (req, res) => {
    res.json({
      success: true,
      message: 'Smart AI Attendance System API',
      version: '1.0.0',
      docs: '/api/health',
    })
  })

  // Mount API routes (both /api and /api/v1 for Vite proxy and versioned clients)
  app.use('/api', apiRoutes)
  app.use('/api/v1', apiRoutes)

  // 404 & centralized error handling
  app.use(notFoundHandler)
  app.use(errorHandler)

  return app
}

export default createApp()
