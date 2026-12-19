const multer = require('multer')
const ApiError = require('../utils/apiError')
const { sendError } = require('../utils/apiResponse')
const logger = require('../utils/logger')
const env = require('../config/env')

// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
  let statusCode = err.statusCode || 500
  let message = err.message || 'Terjadi kesalahan internal pada server'
  let errors = err.errors || null

  if (err instanceof multer.MulterError) {
    statusCode = 400
    if (err.code === 'LIMIT_FILE_SIZE')
      message = 'Ukuran file melebihi batas maksimal 10 MB'
    else
      message = `Gagal mengunggah file: ${err.message}`
  } else if (err.name === 'CastError') {
    statusCode = 400
    message = `Format ID tidak valid pada field ${err.path}`
  } else if (err.name === 'ValidationError') {
    statusCode = 400
    message = 'Validasi skema database gagal'
    errors = Object.values(err.errors).map(e => ({
      field: e.path,
      message: e.message,
    }))
  } else if (err.code === 11000) {
    statusCode = 409
    const dupField = Object.keys(err.keyPattern || err.keyValue || {})[0] || 'data'
    message = `Data duplikat terdeteksi pada field ${dupField}`
  } else if (err.name === 'JsonWebTokenError') {
    statusCode = 401
    message = 'Token tidak valid'
  } else if (err.name === 'TokenExpiredError') {
    statusCode = 401
    message = 'Token telah kedaluwarsa'
  }

  if (statusCode >= 500)
    logger.error(`[${req.method} ${req.originalUrl}]`, err)

  if (env.nodeEnv === 'production' && !(err instanceof ApiError) && statusCode >= 500)
    message = 'Terjadi kesalahan internal pada server'

  return sendError(res, { statusCode, message, errors })
}

const notFoundHandler = (req, res, next) => {
  next(new ApiError(404, `Endpoint ${req.method} ${req.originalUrl} tidak ditemukan`))
}

module.exports = {
  errorHandler,
  notFoundHandler,
}
