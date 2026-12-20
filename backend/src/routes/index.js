import { Router } from 'express'
import { env } from '../config/env.js'
import { getAwsIntegrationStatus } from '../config/aws.js'
import { getAppMode, APP_MODES } from '../models/store.js'
import { sendSuccess } from '../utils/apiResponse.js'
import authRoutes from './authRoutes.js'
import studentRoutes from './studentRoutes.js'
import teacherRoutes from './teacherRoutes.js'
import adminRoutes from './adminRoutes.js'
import attendanceRoutes from './attendanceRoutes.js'
import chatRoutes from './chatRoutes.js'

const router = Router()

router.get('/health', (req, res) => {
  const mode = getAppMode()
  return sendSuccess(
    res,
    {
      status: 'ok',
      mode,
      isDemo: mode === APP_MODES.DEMO,
      isLive: mode === APP_MODES.LIVE,
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
      aws: getAwsIntegrationStatus(),
    },
    'Smart Attendance API is healthy'
  )
})

router.get('/config/mode', (req, res) => {
  const mode = getAppMode()
  const isDemo = mode === APP_MODES.DEMO
  return sendSuccess(
    res,
    {
      mode,
      label: isDemo ? 'Demo Mode (Sample Presentation Data)' : 'Live Mode (Database & AWS)',
      isDemo,
      isLive: !isDemo,
      awsEnabled: !isDemo && env.aws.enabled,
      allowRuntimeSwitch: env.allowModeSwitch,
    },
    'Application mode configuration retrieved'
  )
})

router.use('/auth', authRoutes)
router.use('/students', studentRoutes)
router.use('/teachers', teacherRoutes)
router.use('/admin', adminRoutes)
router.use('/attendance', attendanceRoutes)
router.use('/chat', chatRoutes)

export default router
