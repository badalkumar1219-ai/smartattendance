import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { env } from '../config/env.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const logsDir = path.resolve(__dirname, '../../logs')

function writeToLogFile(line) {
  if (env.nodeEnv === 'test') return
  try {
    if (!fs.existsSync(logsDir)) {
      fs.mkdirSync(logsDir, { recursive: true })
    }
    fs.appendFileSync(path.join(logsDir, 'app.log'), `${line}\n`, 'utf8')
  } catch {
    // Non-fatal if log directory is read-only
  }
}

function formatLog(level, message, meta) {
  const timestamp = new Date().toISOString()
  const base = { timestamp, level, message }
  if (meta && Object.keys(meta).length > 0) {
    base.meta = meta
  }
  return JSON.stringify(base)
}

export const logger = {
  info(message, meta = {}) {
    if (env.nodeEnv === 'test') return
    const line = formatLog('INFO', message, meta)
    console.log(line)
    writeToLogFile(line)
  },
  warn(message, meta = {}) {
    if (env.nodeEnv === 'test') return
    const line = formatLog('WARN', message, meta)
    console.warn(line)
    writeToLogFile(line)
  },
  error(message, meta = {}) {
    if (env.nodeEnv === 'test') return
    const line = formatLog('ERROR', message, meta)
    console.error(line)
    writeToLogFile(line)
  },
}
