import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { env } from '../config/env.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const DB_DIR = path.resolve(__dirname, '../../storage')
const DB_FILE = path.join(DB_DIR, 'attendance-db.json')

/**
 * Lightweight JSON persistence layer for attendance records, face registrations,
 * and registered user S3 object keys.
 * Disabled in `NODE_ENV=test` so unit/integration tests remain isolated.
 */
export function loadPersistedDatabase() {
  if (env.nodeEnv === 'test') return null
  try {
    if (!fs.existsSync(DB_FILE)) return null
    const raw = fs.readFileSync(DB_FILE, 'utf8')
    const parsed = JSON.parse(raw)
    return {
      attendanceRecords: Array.isArray(parsed.attendanceRecords)
        ? parsed.attendanceRecords
        : [],
      faceRecords: Array.isArray(parsed.faceRecords) ? parsed.faceRecords : [],
      users: Array.isArray(parsed.users) ? parsed.users : [],
    }
  } catch {
    return null
  }
}

export function savePersistedDatabase({
  attendanceRecords,
  faceRecords,
  users = [],
}) {
  if (env.nodeEnv === 'test') return
  try {
    if (!fs.existsSync(DB_DIR)) {
      fs.mkdirSync(DB_DIR, { recursive: true, mode: 0o700 })
    }
    const payload = {
      updatedAt: new Date().toISOString(),
      attendanceRecords,
      faceRecords,
      users,
    }
    fs.writeFileSync(DB_FILE, JSON.stringify(payload, null, 2), { mode: 0o600 })
  } catch {
    // Non-fatal if storage directory is read-only
  }
}
