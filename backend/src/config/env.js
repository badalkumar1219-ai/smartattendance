import dotenv from 'dotenv'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

if (process.env.NODE_ENV !== 'test') {
  dotenv.config({ path: path.resolve(__dirname, '../../.env') })
}

const toBool = (val, fallback = false) => {
  if (val === undefined || val === null || val === '') return fallback
  return ['true', '1', 'yes'].includes(String(val).toLowerCase())
}

const toInt = (val, fallback) => {
  const parsed = Number.parseInt(val, 10)
  return Number.isNaN(parsed) ? fallback : parsed
}

const toAppMode = (val) => {
  const normalized = String(val || 'live').toLowerCase().trim()
  return normalized === 'demo' ? 'demo' : 'live'
}

export const env = Object.freeze({
  nodeEnv: process.env.NODE_ENV || 'development',
  port: toInt(process.env.PORT, 5000),
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  appMode: toAppMode(process.env.APP_MODE),
  allowModeSwitch: toBool(process.env.ALLOW_MODE_SWITCH, true),

  jwtSecret: process.env.JWT_SECRET || 'smart-attendance-dev-secret-key',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '24h',
  bcryptSaltRounds: toInt(process.env.BCRYPT_SALT_ROUNDS, 10),

  minAttendanceThreshold: toInt(process.env.MIN_ATTENDANCE_THRESHOLD, 75),
  lateGraceMinutes: toInt(process.env.LATE_GRACE_MINUTES, 10),

  aws: Object.freeze({
    enabled: toBool(process.env.USE_AWS, false),
    region: process.env.AWS_REGION || 'ap-south-1',
    s3Bucket: process.env.AWS_S3_BUCKET || 'smart-attendance-students',
    rekognitionCollectionId:
      process.env.AWS_REKOGNITION_COLLECTION_ID || 'smart-attendance-students',
    rekognitionConfidenceThreshold: toInt(
      process.env.AWS_REKOGNITION_CONFIDENCE_THRESHOLD,
      90
    ),
    dynamoDbTablePrefix:
      process.env.AWS_DYNAMODB_TABLE_PREFIX || 'smart_attendance_',
    snsTopicArn: process.env.AWS_SNS_TOPIC_ARN || '',
  }),

  ai: Object.freeze({
    provider: (process.env.AI_PROVIDER || 'auto').toLowerCase(),
    apiKey:
      process.env.AI_API_KEY ||
      process.env.GEMINI_API_KEY ||
      process.env.OPENAI_API_KEY ||
      '',
    model: process.env.AI_MODEL || '',
    apiBaseUrl: process.env.AI_API_BASE_URL || '',
    timeoutMs: toInt(process.env.AI_TIMEOUT_MS, 15000),
  }),
})
