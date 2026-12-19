const mongoose = require('mongoose')

const cashAdvanceSchema = new mongoose.Schema(
  {
    advanceNumber: { type: String, required: true, unique: true, trim: true },
    requesterId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    requesterRole: { type: String, default: '' },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    purpose: { type: String, required: true, trim: true },
    requestedAmount: { type: Number, required: true, min: 1 },
    approvedAmount: { type: Number, default: 0, min: 0 },
    settledAmount: { type: Number, default: 0, min: 0 },
    returnedAmount: { type: Number, default: 0, min: 0 },
    outstandingAmount: { type: Number, default: 0 },
    requiresDirectorApproval: { type: Boolean, default: false },
    status: {
      type: String,
      enum: [
        'pending_pm',
        'pending_finance',
        'pending_director',
        'approved',
        'disbursed',
        'partially_settled',
        'settled',
        'rejected',
        'deducted_payroll',
      ],
      default: 'pending_pm',
      index: true,
    },
    approvals: {
      pm: { by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }, at: { type: Date, default: null }, note: { type: String, default: '' } },
      finance: { by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }, at: { type: Date, default: null }, note: { type: String, default: '' } },
      director: { by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }, at: { type: Date, default: null }, note: { type: String, default: '' } },
    },
    disbursedAt: { type: Date, default: null },
    bankAccountId: { type: mongoose.Schema.Types.ObjectId, ref: 'ChartOfAccount', default: null },
    settlementItems: [{
      category: { type: String, required: true },
      description: { type: String, required: true },
      amount: { type: Number, required: true, min: 0 },
      receiptUrl: { type: String, default: null },
    }],
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'cash_advances' },
)

module.exports = mongoose.model('CashAdvance', cashAdvanceSchema)
