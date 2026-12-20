import { Router } from 'express'
import {
  getAllTeachers,
  getTeacherById,
  createTeacher,
  updateTeacher,
  deleteTeacher,
  getTeacherDashboard,
  getTeacherClasses,
  createTeacherClass,
  getClassStudents,
} from '../controllers/teacherController.js'
import {
  authenticate,
  authorize,
  authorizeSelfOrRoles,
} from '../middleware/authMiddleware.js'
import { validate } from '../middleware/validateMiddleware.js'
import {
  validateCreateTeacher,
  validateUpdateTeacher,
  validateCreateClass,
} from '../validators/validators.js'
import { ROLES } from '../models/store.js'

const router = Router()

router.use(authenticate)

router.get('/', authorize(ROLES.ADMIN, ROLES.TEACHER), getAllTeachers)
router.post(
  '/',
  authorize(ROLES.ADMIN),
  validate(validateCreateTeacher),
  createTeacher
)

router.get('/me/dashboard', authorize(ROLES.TEACHER), getTeacherDashboard)
router.get('/me/classes', authorize(ROLES.TEACHER), getTeacherClasses)
router.post(
  '/me/classes',
  authorize(ROLES.TEACHER),
  validate(validateCreateClass),
  createTeacherClass
)

router.get(
  '/classes/:classId/students',
  authorize(ROLES.TEACHER, ROLES.ADMIN),
  getClassStudents
)

router.get(
  '/:id/dashboard',
  authorizeSelfOrRoles('id', ROLES.ADMIN),
  getTeacherDashboard
)
router.get(
  '/:id/classes',
  authorizeSelfOrRoles('id', ROLES.ADMIN),
  getTeacherClasses
)
router.post(
  '/:id/classes',
  authorizeSelfOrRoles('id', ROLES.ADMIN),
  validate(validateCreateClass),
  createTeacherClass
)

router.get('/:id', authorize(ROLES.ADMIN, ROLES.TEACHER), getTeacherById)
router.patch(
  '/:id',
  authorizeSelfOrRoles('id', ROLES.ADMIN),
  validate(validateUpdateTeacher),
  updateTeacher
)
router.delete('/:id', authorize(ROLES.ADMIN), deleteTeacher)

export default router
