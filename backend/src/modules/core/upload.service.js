const fs = require('fs')
const path = require('path')
const multer = require('multer')
const { v4: uuidv4 } = require('uuid')
const env = require('../../config/env')
const ApiError = require('../../utils/apiError')

const ALLOWED_EXTENSIONS = new Set([
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.pdf',
  '.xlsx',
  '.docx',
])

const ALLOWED_MODULES = new Set([
  'core',
  'crm',
  'project',
  'inventory',
  'finance',
  'hris',
  'general',
])

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024 // 10 MB

const resolveModuleName = rawModule => {
  const cleaned = String(rawModule || 'general').toLowerCase().trim()
  return ALLOWED_MODULES.has(cleaned) ? cleaned : 'general'
}

const storage = multer.diskStorage({
  destination(req, file, cb) {
    const moduleName = resolveModuleName(req.body?.module || req.query?.module)
    const now = new Date()
    const year = String(now.getFullYear())
    const month = String(now.getMonth() + 1).padStart(2, '0')
    const baseDir = path.resolve(__dirname, '../../..', env.uploadDir)
    const targetDir = path.join(baseDir, moduleName, year, month)

    fs.mkdirSync(targetDir, { recursive: true })
    req._uploadMeta = { moduleName, year, month }
    cb(null, targetDir)
  },
  filename(req, file, cb) {
    const ext = path.extname(file.originalname || '').toLowerCase()
    const safeName = `${Date.now()}-${uuidv4()}${ext}`
    cb(null, safeName)
  },
})

const fileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname || '').toLowerCase()
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    return cb(
      new ApiError(
        400,
        `Tipe file tidak diizinkan. Format yang didukung: ${Array.from(ALLOWED_EXTENSIONS).join(', ')}`,
      ),
    )
  }

  return cb(null, true)
}

const uploadSingleMiddleware = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
  },
}).single('file')

const buildFilePayload = req => {
  if (!req.file)
    throw new ApiError(400, 'File wajib diunggah pada field "file"')

  const meta = req._uploadMeta || { moduleName: 'general', year: '', month: '' }
  const relativeUrl = `/uploads/${meta.moduleName}/${meta.year}/${meta.month}/${req.file.filename}`

  return {
    filename: req.file.filename,
    originalName: req.file.originalname,
    url: relativeUrl,
    size: req.file.size,
    mimeType: req.file.mimetype,
  }
}

module.exports = {
  uploadSingleMiddleware,
  buildFilePayload,
  ALLOWED_EXTENSIONS,
  MAX_FILE_SIZE_BYTES,
}
