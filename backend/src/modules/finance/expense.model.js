const mongoose = require('mongoose')

const expenseSchema = new mongoose.Schema(
  {
    expenseNumber: { type: String, required: true, unique: true, trim: true },
    requesterId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', default: null, index: true },
    expenseAccountId: { type: mongoose.Schema.Types.ObjectId, ref: 'ChartOfAccount', required: true },
    category: { type: String, default: 'operational', trim: true },
    expenseDate: { type: Date, default: Date.now },
    amount: { type: Number, required: true, min: 1 },
    description: { type: String, required: true, trim: true },
    receiptUrl: { type: String, default: null },
    status: {
      type: String,
      enum: ['pending_pm', 'pending_finance', 'pending_director', 'approved', 'paid', 'rejected'],
      default: 'pending_finance',
      index: true,
    },
    requiresDirectorApproval: { type: Boolean, default: false },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'expenses' },
)

module.exports = mongoose.model('Expense', expenseSchema)
