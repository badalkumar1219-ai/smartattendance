import { verifyToken } from '../services/authService.js'
import {
  store,
  sanitizeUser,
  getAppMode,
  getModeVersion,
  runWithAppMode,
} from '../models/store.js'
import { env } from '../config/env.js'
import { UnauthorizedError, ForbiddenError } from '../utils/AppError.js'

/**
 * Extracts and verifies the JWT Bearer token from the Authorization header.
 * Runs the remainder of the request inside the token's isolated Demo or Live mode store.
 */
export function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization || ''
    if (!authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedError('Missing or invalid Authorization Bearer header')
    }

    const token = authHeader.slice(7).trim()
    const payload = verifyToken(token)

    // Reject tokens issued before an Admin global mode switch
    if (
      payload.modeVersion !== undefined &&
      payload.modeVersion !== getModeVersion()
    ) {
      throw new UnauthorizedError(
        `Session was issued before a system mode switch to ${getAppMode().toUpperCase()}. Please sign in again.`,
        'TOKEN_MODE_MISMATCH'
      )
    }

    const tokenMode = payload.mode || getAppMode()
    if (!env.allowModeSwitch && tokenMode !== getAppMode()) {
      throw new UnauthorizedError(
        `Session mode (${tokenMode}) does not match active server mode (${getAppMode()}).`,
        'TOKEN_MODE_MISMATCH'
      )
    }

    return runWithAppMode(tokenMode, () => {
      const user = store.users.find((u) => u.id === payload.sub)
      if (!user) {
        throw new UnauthorizedError('User associated with token no longer exists')
      }
      if (user.status === 'inactive') {
        throw new UnauthorizedError('Account is inactive', 'ACCOUNT_INACTIVE')
      }

      req.user = sanitizeUser(user)
      req.token = token
      req.appMode = tokenMode
      res.setHeader('X-App-Mode', tokenMode)
      return next()
    })
  } catch (err) {
    return next(err)
  }
}

/**
 * Role-based access control middleware.
 * Usage: authorize('admin', 'teacher')
 */
export function authorize(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return next(new UnauthorizedError('Authentication required'))
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new ForbiddenError(
          `Role '${req.user.role}' is not authorized to access this resource`
        )
      )
    }
    next()
  }
}

/**
 * Allows access if the authenticated user owns the target resource ID
 * OR has one of the privileged roles.
 */
export function authorizeSelfOrRoles(paramName = 'id', ...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return next(new UnauthorizedError('Authentication required'))
    }
    const targetId = req.params[paramName]
    if (req.user.id === targetId || allowedRoles.includes(req.user.role)) {
      return next()
    }
    return next(
      new ForbiddenError('You are not authorized to access another user’s resource')
    )
  }
}
