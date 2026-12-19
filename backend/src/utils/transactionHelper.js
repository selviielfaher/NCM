const mongoose = require('mongoose')
const logger = require('./logger')

/**
 * Menjalankan operasi multi-koleksi di dalam Mongoose Session/Transaction.
 * Pada environment development dengan MongoDB standalone (non-replica-set),
 * secara aman fallback menjalankan fungsi tanpa session agar pengujian lokal tidak terblokir.
 */
const runInTransaction = async callback => {
  const session = await mongoose.startSession()
  try {
    let result
    await session.withTransaction(async () => {
      result = await callback(session)
    })
    return result
  } catch (err) {
    const isStandaloneError = err?.code === 20
      || err?.codeName === 'IllegalOperation'
      || String(err?.message || '').includes('Transaction numbers are only allowed on a replica set')

    if (isStandaloneError) {
      logger.warn('MongoDB standalone terdeteksi (non-replica-set): menjalankan operasi tanpa transaksi session.')
      return callback(null)
    }

    throw err
  } finally {
    await session.endSession()
  }
}

module.exports = {
  runInTransaction,
}
