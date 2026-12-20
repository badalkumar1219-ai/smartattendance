import { Router } from 'express'
import {
  getAdminDashboard,
  getDepartments,
  getReports,
  getAlerts,
  createAlert,
  resolveAlert,
  getSettings,
  updateSettings,
  getAuditLogs,
  switchAppMode,
} from '../controllers/adminController.js'
import { authenticate, authorize } from '../middleware/authMiddleware.js'
import { validate } from '../middleware/validateMiddleware.js'
import { validateUpdateSettings } from '../validators/validators.js'
import { ROLES } from '../models/store.js'

const router = Router()

router.use(authenticate, authorize(ROLES.ADMIN))

router.get('/dashboard', getAdminDashboard)
router.get('/departments', getDepartments)
router.get('/reports', getReports)
router.get('/alerts', getAlerts)
router.post('/alerts', createAlert)
router.patch('/alerts/:id/resolve', resolveAlert)
router.get('/settings', getSettings)
router.put('/settings', validate(validateUpdateSettings), updateSettings)
router.patch('/mode', switchAppMode)
router.get('/audit-logs', getAuditLogs)

export default router
