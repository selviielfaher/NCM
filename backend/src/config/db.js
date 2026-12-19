const mongoose = require('mongoose')
const env = require('./env')
const logger = require('../utils/logger')

const connectDB = async () => {
  try {
    mongoose.set('strictQuery', true)
    const conn = await mongoose.connect(env.mongodbUri)
    logger.info(`MongoDB terhubung: ${conn.connection.host}/${conn.connection.name}`)
    return conn
  } catch (error) {
    logger.error('Gagal terhubung ke MongoDB:', error.message)
    throw error
  }
}

module.exports = { connectDB }
