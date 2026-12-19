const mongoose = require('mongoose')

const allocationSchema = new mongoose.Schema(
  {
    shareholderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Shareholder', required: true },
    name: { type: String, required: true },
    ownershipPercent: { type: Number, required: true },
    amount: { type: Number, required: true, min: 0 },
  },
  { _id: false },
)

const dividendDistributionSchema = new mongoose.Schema(
  {
    distributionNumber: { type: String, required: true, unique: true, trim: true },
    period: { type: String, required: true, trim: true }, // ex: 2026-Q4 / 2026
    distributionDate: { type: Date, default: Date.now },
    totalAmount: { type: Number, required: true, min: 1 },
    bankAccountId: { type: mongoose.Schema.Types.ObjectId, ref: 'ChartOfAccount', default: null },
    allocations: [allocationSchema],
    notes: { type: String, default: '', trim: true },
    status: { type: String, enum: ['paid'], default: 'paid' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'dividend_distributions' },
)

module.exports = mongoose.model('DividendDistribution', dividendDistributionSchema)
