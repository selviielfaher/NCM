const mongoose = require('mongoose')

const chartOfAccountSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true },
    accountType: {
      type: String,
      enum: ['asset', 'liability', 'equity', 'revenue', 'expense'],
      required: true,
      index: true,
    },
    normalBalance: { type: String, enum: ['debit', 'credit'], required: true },
    parentId: { type: mongoose.Schema.Types.ObjectId, ref: 'ChartOfAccount', default: null },
    isSystem: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'chart_of_accounts' },
)

module.exports = mongoose.model('ChartOfAccount', chartOfAccountSchema)
