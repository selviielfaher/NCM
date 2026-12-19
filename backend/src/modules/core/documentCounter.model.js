const mongoose = require('mongoose')

const documentCounterSchema = new mongoose.Schema(
  {
    module: { type: String, required: true, trim: true },
    prefix: { type: String, required: true, uppercase: true, trim: true },
    year: { type: Number, required: true },
    month: { type: Number, required: true },
    lastSequence: { type: Number, default: 0 },
  },
  {
    timestamps: true,
    collection: 'document_counters',
  },
)

documentCounterSchema.index({ prefix: 1, year: 1, month: 1 }, { unique: true })

module.exports = mongoose.model('DocumentCounter', documentCounterSchema)
