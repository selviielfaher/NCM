const mongoose = require('mongoose')

const depreciationEntrySchema = new mongoose.Schema(
  {
    period: { type: String, required: true }, // YYYY-MM
    amount: { type: Number, required: true, min: 0 },
    journalEntryId: { type: mongoose.Schema.Types.ObjectId, ref: 'JournalEntry', default: null },
    postedAt: { type: Date, default: Date.now },
  },
  { _id: false },
)

const fixedAssetSchema = new mongoose.Schema(
  {
    assetCode: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: ['it_equipment', 'vehicle', 'machinery_tools', 'furniture', 'building', 'other'],
      default: 'it_equipment',
      index: true,
    },
    acquisitionDate: { type: Date, required: true },
    acquisitionCost: { type: Number, required: true, min: 1 },
    salvageValue: { type: Number, default: 0, min: 0 },
    usefulLifeMonths: { type: Number, required: true, min: 1 },
    depreciationMethod: {
      type: String,
      enum: ['straight_line'],
      default: 'straight_line',
    },
    accumulatedDepreciation: { type: Number, default: 0, min: 0 },
    bookValue: { type: Number, required: true, min: 0 },
    lastDepreciatedPeriod: { type: String, default: '' },
    depreciationHistory: [depreciationEntrySchema],
    status: {
      type: String,
      enum: ['active', 'fully_depreciated', 'disposed'],
      default: 'active',
      index: true,
    },
    assignedTo: { type: String, default: '', trim: true },
    notes: { type: String, default: '', trim: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'fixed_assets' },
)

module.exports = mongoose.model('FixedAsset', fixedAssetSchema)
