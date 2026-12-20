const path = require('path')
const express = require('express')
const cors = require('cors')
const helmet = require('helmet')
const morgan = require('morgan')
const env = require('./config/env')
const corsOptions = require('./config/cors')
const apiV1Routes = require('./routes')
const { notFoundHandler, errorHandler } = require('./middlewares/error.middleware')
const { sanitizeNoSql, apiRateLimiter } = require('./middlewares/security.middleware')

const app = express()

app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
}))
app.use(cors(corsOptions))
app.use(express.json({ limit: '2mb' }))
app.use(express.urlencoded({ extended: true, limit: '2mb' }))
app.use(sanitizeNoSql)

if (env.nodeEnv !== 'test')
  app.use(morgan(env.nodeEnv === 'production' ? 'combined' : 'dev'))

// Static uploads directory
const uploadsPath = path.resolve(__dirname, '..', env.uploadDir)
app.use('/uploads', express.static(uploadsPath))

// API v1
app.use('/api/v1', apiRateLimiter, apiV1Routes)

// Error handling
app.use(notFoundHandler)
app.use(errorHandler)

module.exports = app
