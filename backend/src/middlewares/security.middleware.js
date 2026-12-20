const { rateLimit } = require('express-rate-limit')

const sanitizeObject = value => {
  if (Array.isArray(value))
    return value.map(sanitizeObject)

  if (value && typeof value === 'object' && !(value instanceof Date)) {
    const clean = {}
    for (const [k, v] of Object.entries(value)) {
      if (k.startsWith('$') || k.includes('.'))
        continue
      clean[k] = sanitizeObject(v)
    }
    return clean
  }

  return value
}

const sanitizeNoSql = (req, res, next) => {
  if (req.body && typeof req.body === 'object')
    req.body = sanitizeObject(req.body)
  if (req.query && typeof req.query === 'object')
    req.query = sanitizeObject(req.query)
  if (req.params && typeof req.params === 'object')
    req.params = sanitizeObject(req.params)
  next()
}

const apiRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 500,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Terlalu banyak permintaan dari IP Anda. Silakan coba lagi beberapa saat.',
  },
})

const loginRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Terlalu banyak percobaan login gagal. Silakan coba lagi dalam 15 menit.',
  },
})

module.exports = {
  sanitizeNoSql,
  apiRateLimiter,
  loginRateLimiter,
}
