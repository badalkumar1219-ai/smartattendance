import { Router } from 'express'
import {
  getAttendanceRecords,
  getTodayAttendance,
  getAttendanceById,
  markAttendance,
  markFaceAttendance,
  markBulkClassAttendance,
  updateAttendanceRecord,
  deleteAttendanceRecord,
  exportAttendance,
} from '../controllers/attendanceController.js'
import { authenticate, authorize } from '../middleware/authMiddleware.js'
import { validate } from '../middleware/validateMiddleware.js'
import {
  validateMarkAttendance,
  validateFaceMarkAttendance,
  validateBulkAttendance,
  validateUpdateAttendance,
} from '../validators/validators.js'
import { ROLES } from '../models/store.js'

const router = Router()

router.use(authenticate)

router.get('/today', getTodayAttendance)
router.get('/export', authorize(ROLES.TEACHER, ROLES.ADMIN), exportAttendance)
router.post(
  '/face-mark',
  validate(validateFaceMarkAttendance),
  markFaceAttendance
)
router.post(
  '/bulk',
  authorize(ROLES.TEACHER, ROLES.ADMIN),
  validate(validateBulkAttendance),
  markBulkClassAttendance
)

router.get('/', getAttendanceRecords)
router.post('/', validate(validateMarkAttendance), markAttendance)
router.get('/:id', getAttendanceById)
router.patch(
  '/:id',
  authorize(ROLES.TEACHER, ROLES.ADMIN),
  validate(validateUpdateAttendance),
  updateAttendanceRecord
)
router.delete('/:id', authorize(ROLES.ADMIN), deleteAttendanceRecord)

export default router
