const mongoose = require('mongoose')

const payrollSchema = new mongoose.Schema(
  {
    payrollNumber: { type: String, required: true, unique: true, trim: true },
    period: { type: String, required: true, unique: true, trim: true },
    periodStart: { type: Date, required: true },
    periodEnd: { type: Date, required: true },
    status: {
      type: String,
      enum: ['draft', 'pending_approval', 'approved', 'paid', 'rejected'],
      default: 'draft',
      index: true,
    },
    totalEmployees: { type: Number, default: 0 },
    totalGrossPay: { type: Number, default: 0 },
    totalDeductions: { type: Number, default: 0 },
    totalNetPay: { type: Number, default: 0 },
    bankAccountId: { type: mongoose.Schema.Types.ObjectId, ref: 'ChartOfAccount', default: null },
    approval: {
      requestedAt: { type: Date, default: null },
      reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      reviewedAt: { type: Date, default: null },
      note: { type: String, default: '' },
    },
    paidAt: { type: Date, default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'payrolls' },
)

module.exports = mongoose.model('Payroll', payrollSchema)
