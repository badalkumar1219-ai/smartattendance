import { Router } from 'express'
import {
  getAllStudents,
  getStudentById,
  createStudent,
  updateStudent,
  deleteStudent,
  getStudentDashboard,
  getStudentAttendanceSummary,
  getStudentFaceStatus,
  registerStudentFace,
  deleteStudentFace,
} from '../controllers/studentController.js'
import {
  authenticate,
  authorize,
  authorizeSelfOrRoles,
} from '../middleware/authMiddleware.js'
import { validate } from '../middleware/validateMiddleware.js'
import {
  validateCreateStudent,
  validateUpdateStudent,
} from '../validators/validators.js'
import { ROLES } from '../models/store.js'

const router = Router()

router.use(authenticate)

router.get('/', authorize(ROLES.ADMIN, ROLES.TEACHER), getAllStudents)
router.post(
  '/',
  authorize(ROLES.ADMIN),
  validate(validateCreateStudent),
  createStudent
)

router.get('/me/dashboard', authorize(ROLES.STUDENT), getStudentDashboard)
router.get('/me/face-status', authorize(ROLES.STUDENT), getStudentFaceStatus)
router.post('/me/face-register', authorize(ROLES.STUDENT), registerStudentFace)

router.get(
  '/:id/dashboard',
  authorizeSelfOrRoles('id', ROLES.ADMIN, ROLES.TEACHER),
  getStudentDashboard
)
router.get(
  '/:id/attendance',
  authorizeSelfOrRoles('id', ROLES.ADMIN, ROLES.TEACHER),
  getStudentAttendanceSummary
)
router.get(
  '/:id/face-status',
  authorizeSelfOrRoles('id', ROLES.ADMIN, ROLES.TEACHER),
  getStudentFaceStatus
)
router.post(
  '/:id/face-register',
  authorizeSelfOrRoles('id', ROLES.ADMIN),
  registerStudentFace
)
router.delete(
  '/:id/face-register',
  authorize(ROLES.ADMIN),
  deleteStudentFace
)

router.get(
  '/:id',
  authorizeSelfOrRoles('id', ROLES.ADMIN, ROLES.TEACHER),
  getStudentById
)
router.patch(
  '/:id',
  authorizeSelfOrRoles('id', ROLES.ADMIN, ROLES.TEACHER),
  validate(validateUpdateStudent),
  updateStudent
)
router.delete('/:id', authorize(ROLES.ADMIN), deleteStudent)

export default router
