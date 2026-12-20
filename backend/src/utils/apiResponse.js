export function sendSuccess(res, data = null, message = 'Success', statusCode = 200, meta = null) {
  const payload = {
    success: true,
    message,
    data,
  }
  if (meta) {
    payload.meta = meta
  }
  return res.status(statusCode).json(payload)
}

export function sendCreated(res, data = null, message = 'Created successfully') {
  return sendSuccess(res, data, message, 201)
}

export function sendPaginated(res, items, { page, limit, total }, message = 'Success') {
  const totalPages = Math.max(1, Math.ceil(total / limit))
  return sendSuccess(res, items, message, 200, {
    pagination: {
      page,
      limit,
      total,
      totalPages,
      hasNextPage: page < totalPages,
      hasPrevPage: page > 1,
    },
  })
}
