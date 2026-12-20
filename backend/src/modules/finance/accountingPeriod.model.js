const mongoose = require('mongoose')

const accountingPeriodSchema = new mongoose.Schema(
  {
    period: { type: String, required: true, trim: true }, // Format: YYYY-MM
    status: {
      type: String,
      enum: ['open', 'closed'],
      default: 'open',
      index: true,
    },
    notes: { type: String, default: '', trim: true },
    snapshot: { type: mongoose.Schema.Types.Mixed, default: null },
    closedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    closedAt: { type: Date, default: null },
    reopenedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reopenedAt: { type: Date, default: null },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'accounting_periods' },
)

accountingPeriodSchema.index(
  { period: 1 },
  { unique: true, partialFilterExpression: { isDeleted: false } },
)

module.exports = mongoose.model('AccountingPeriod', accountingPeriodSchema)
