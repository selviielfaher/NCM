const path = require('path')
const dotenv = require('dotenv')

dotenv.config({ path: path.resolve(__dirname, '../../.env') })

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 5000,
  mongodbUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/ncm_db',
  jwtSecret: process.env.JWT_SECRET || 'ncm_dev_jwt_secret',
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || 'ncm_dev_refresh_secret',
  jwtAccessExpiresIn: '15m',
  jwtRefreshExpiresIn: '7d',
  jwtRefreshExpiresMs: 7 * 24 * 60 * 60 * 1000,
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  uploadDir: process.env.UPLOAD_DIR || './uploads',
  superAdmin: {
    name: process.env.SUPER_ADMIN_NAME || 'Super Admin NCM',
    email: process.env.SUPER_ADMIN_EMAIL || 'admin@nirtara.co.id',
    password: process.env.SUPER_ADMIN_PASSWORD || 'Admin123!',
  },
}

module.exports = env
