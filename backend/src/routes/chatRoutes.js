import { Router } from 'express'
import {
  sendMessage,
  getHistory,
  deleteHistory,
} from '../controllers/chatController.js'
import { authenticate } from '../middleware/authMiddleware.js'
import { validate } from '../middleware/validateMiddleware.js'
import { validateChatMessage } from '../validators/validators.js'

const router = Router()

router.use(authenticate)

router.get('/history', getHistory)
router.delete('/history', deleteHistory)
router.post('/', validate(validateChatMessage), sendMessage)

export default router
