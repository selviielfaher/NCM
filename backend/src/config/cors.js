const env = require('./env')

const allowedOrigins = env.corsOrigin
  .split(',')
  .map(origin => origin.trim())
  .filter(Boolean)

const corsOptions = {
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin))
      return callback(null, true)

    return callback(new Error(`Origin ${origin} tidak diizinkan oleh CORS`))
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}

module.exports = corsOptions
