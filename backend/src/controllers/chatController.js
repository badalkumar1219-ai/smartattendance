import { asyncHandler } from '../utils/asyncHandler.js'
import { sendSuccess } from '../utils/apiResponse.js'
import {
  generateChatResponse,
  getChatHistory,
  clearChatHistory,
} from '../services/chatService.js'

export const sendMessage = asyncHandler(async (req, res) => {
  const result = await generateChatResponse({
    user: req.user,
    message: req.body.message,
  })
  return sendSuccess(res, result, 'Chat response generated')
})

export const getHistory = asyncHandler(async (req, res) => {
  const messages = getChatHistory(req.user.id)
  return sendSuccess(res, { messages }, 'Chat history retrieved')
})

export const deleteHistory = asyncHandler(async (req, res) => {
  clearChatHistory(req.user.id)
  return sendSuccess(res, { messages: [] }, 'Chat history cleared')
})
