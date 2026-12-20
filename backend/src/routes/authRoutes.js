import { Router } from 'express'
import {
  login,
  register,
  logout,
  getMe,
  changePassword,
} from '../controllers/authController.js'
import { authenticate } from '../middleware/authMiddleware.js'
import { validate } from '../middleware/validateMiddleware.js'
import {
  validateLogin,
  validateRegister,
  validateChangePassword,
} from '../validators/validators.js'

const router = Router()

router.post('/login', validate(validateLogin), login)
router.post('/register', validate(validateRegister), register)
router.post('/logout', authenticate, logout)
router.get('/me', authenticate, getMe)
router.patch(
  '/change-password',
  authenticate,
  validate(validateChangePassword),
  changePassword
)

export default router
