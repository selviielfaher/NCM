const mongoose = require('mongoose')

const bankAccountSchema = new mongoose.Schema(
  {
    bankName: { type: String, required: true, trim: true },
    accountNumber: { type: String, default: '', trim: true },
    accountHolder: { type: String, default: '', trim: true },
    accountKind: {
      type: String,
      enum: ['bank', 'cash'],
      default: 'bank',
    },
    coaAccountId: { type: mongoose.Schema.Types.ObjectId, ref: 'ChartOfAccount', required: true, index: true },
    isDefault: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
    notes: { type: String, default: '', trim: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'bank_accounts' },
)

module.exports = mongoose.model('BankAccount', bankAccountSchema)
