const mongoose = require('mongoose')

const operationalBudgetSchema = new mongoose.Schema(
  {
    period: { type: String, required: true, trim: true, index: true }, // Format: YYYY-MM
    category: {
      type: String,
      enum: ['payroll', 'petty_cash', 'utilities', 'internet_telecom', 'it_subscription', 'office_supplies', 'rent_maintenance', 'transport', 'other'],
      required: true,
      index: true,
    },
    accountId: { type: mongoose.Schema.Types.ObjectId, ref: 'ChartOfAccount', default: null },
    budgetAmount: { type: Number, required: true, min: 0 },
    notes: { type: String, default: '', trim: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'operational_budgets' },
)

operationalBudgetSchema.index(
  { period: 1, category: 1 },
  { unique: true, partialFilterExpression: { isDeleted: false } },
)

module.exports = mongoose.model('OperationalBudget', operationalBudgetSchema)
