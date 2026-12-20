const mongoose = require('mongoose')

const pettyCashTransactionSchema = new mongoose.Schema(
  {
    txNumber: { type: String, required: true, unique: true, trim: true },
    txType: {
      type: String,
      enum: ['topup', 'expense'],
      required: true,
      index: true,
    },
    txDate: { type: Date, default: Date.now, index: true },
    category: {
      type: String,
      enum: ['topup', 'utilities', 'internet_telecom', 'it_subscription', 'office_supplies', 'rent_maintenance', 'transport', 'other'],
      default: 'other',
      index: true,
    },
    accountId: { type: mongoose.Schema.Types.ObjectId, ref: 'ChartOfAccount', default: null },
    amount: { type: Number, required: true, min: 1 },
    description: { type: String, required: true, trim: true },
    receiptUrl: { type: String, default: null },
    status: {
      type: String,
      enum: ['posted'],
      default: 'posted',
    },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'petty_cash_transactions' },
)

module.exports = mongoose.model('PettyCashTransaction', pettyCashTransactionSchema)
