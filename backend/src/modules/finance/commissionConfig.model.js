const mongoose = require('mongoose')

const commissionConfigSchema = new mongoose.Schema(
  {
    roleType: {
      type: String,
      enum: ['sales', 'director'],
      required: true,
      unique: true,
    },
    ratePercent: { type: Number, required: true, min: 0, max: 100 },
    calculationBasis: { type: String, enum: ['gross_margin'], default: 'gross_margin' },
    minMarginPercent: { type: Number, default: 0, min: 0, max: 100 },
    isActive: { type: Boolean, default: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    notes: { type: String, default: '' },
  },
  { timestamps: true, collection: 'commission_configs' },
)

module.exports = mongoose.model('CommissionConfig', commissionConfigSchema)
