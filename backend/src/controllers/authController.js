import { asyncHandler } from '../utils/asyncHandler.js'
import { sendSuccess, sendCreated } from '../utils/apiResponse.js'
import {
  loginUser,
  registerUser,
  logoutToken,
  changeUserPassword,
} from '../services/authService.js'

export const login = asyncHandler(async (req, res) => {
  const { email, password, mode } = req.body
  const result = await loginUser({ email, password, mode })
  return sendSuccess(res, result, 'Login successful')
})

export const register = asyncHandler(async (req, res) => {
  const result = await registerUser(req.body)
  return sendCreated(res, result, 'Registration successful')
})

export const logout = asyncHandler(async (req, res) => {
  logoutToken(req.token, req.user)
  return sendSuccess(res, null, 'Logged out successfully')
})

export const getMe = asyncHandler(async (req, res) => {
  return sendSuccess(res, { user: req.user }, 'Current user retrieved')
})

export const changePassword = asyncHandler(async (req, res) => {
  await changeUserPassword(req.user.id, req.body)
  return sendSuccess(res, null, 'Password updated successfully')
})
