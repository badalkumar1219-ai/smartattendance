/**
 * Wraps async Express route/controller handlers and forwards rejections
 * to Express's centralized error-handling middleware.
 */
export function asyncHandler(fn) {
  return function wrappedHandler(req, res, next) {
    Promise.resolve(fn(req, res, next)).catch(next)
  }
}
