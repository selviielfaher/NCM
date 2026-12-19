const app = require('./app')
const env = require('./config/env')
const { connectDB } = require('./config/db')
const logger = require('./utils/logger')

const startServer = async () => {
  try {
    await connectDB()
    app.listen(env.port, () => {
      logger.info(`NCM Backend berjalan di http://localhost:${env.port} (${env.nodeEnv})`)
    })
  } catch (err) {
    logger.error('Gagal menjalankan server:', err.message)
    process.exit(1)
  }
}

startServer()
