import { BadRequestError } from '../utils/AppError.js'

/**
 * Runs a validator function against `req[target]` (body, query, or params).
 * The validator returns an array of `{ field, message }` error objects.
 */
export function validate(validatorFn, target = 'body') {
  return (req, res, next) => {
    const data = req[target] ?? {}
    const errors = validatorFn(data, req)
    if (Array.isArray(errors) && errors.length > 0) {
      return next(
        new BadRequestError('Validation failed', { errors }, 'VALIDATION_ERROR')
      )
    }
    next()
  }
}
