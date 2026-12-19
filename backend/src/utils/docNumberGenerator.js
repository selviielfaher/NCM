const DocumentCounter = require('../modules/core/documentCounter.model')

/**
 * Generate nomor dokumen otomatis secara atomik.
 * Format default: <PREFIX>/<YYYY>/<MM>/<SEQ_3_DIGIT> (contoh: INV/2026/12/001)
 */
const generate = async (prefix, moduleName = 'core', options = {}) => {
  const normalizedPrefix = String(prefix).trim().toUpperCase()
  const now = options.date ? new Date(options.date) : new Date()
  const year = now.getFullYear()
  const month = now.getMonth() + 1
  const padLength = options.padLength || 3

  const findOptions = {
    new: true,
    upsert: true,
    setDefaultsOnInsert: true,
  }

  if (options.session)
    findOptions.session = options.session

  const counter = await DocumentCounter.findOneAndUpdate(
    { prefix: normalizedPrefix, year, month },
    {
      $inc: { lastSequence: 1 },
      $setOnInsert: { module: moduleName },
    },
    findOptions,
  )

  const monthStr = String(month).padStart(2, '0')
  const seqStr = String(counter.lastSequence).padStart(padLength, '0')

  if (options.includeMonth === false)
    return `${normalizedPrefix}/${year}/${seqStr}`

  return `${normalizedPrefix}/${year}/${monthStr}/${seqStr}`
}

module.exports = {
  generate,
}
