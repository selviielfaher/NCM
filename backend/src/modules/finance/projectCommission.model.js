const mongoose = require('mongoose')

const projectCommissionSchema = new mongoose.Schema(
  {
    commissionNumber: { type: String, required: true, unique: true, trim: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    recipientId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    roleType: { type: String, enum: ['sales', 'director'], required: true },
    revenueExTax: { type: Number, required: true, default: 0 },
    totalCost: { type: Number, required: true, default: 0 },
    grossMarginAmount: { type: Number, required: true, default: 0 },
    appliedRatePercent: { type: Number, required: true, min: 0, max: 100 },
    commissionAmount: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ['draft', 'approved', 'paid', 'included_in_payroll', 'cancelled'],
      default: 'draft',
      index: true,
    },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    approvedAt: { type: Date, default: null },
    paidAt: { type: Date, default: null },
    bankAccountId: { type: mongoose.Schema.Types.ObjectId, ref: 'ChartOfAccount', default: null },
    notes: { type: String, default: '' },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'project_commissions' },
)

module.exports = mongoose.model('ProjectCommission', projectCommissionSchema)
