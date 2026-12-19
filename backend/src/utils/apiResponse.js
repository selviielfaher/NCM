const sendSuccess = (res, { statusCode = 200, message = 'Berhasil', data = null, meta = null } = {}) => {
  const payload = {
    success: true,
    message,
    data,
  }

  if (meta)
    payload.meta = meta

  return res.status(statusCode).json(payload)
}

const sendError = (res, { statusCode = 500, message = 'Terjadi kesalahan pada server', errors = null } = {}) => {
  const payload = {
    success: false,
    message,
  }

  if (errors)
    payload.errors = errors

  return res.status(statusCode).json(payload)
}

module.exports = {
  sendSuccess,
  sendError,
}
