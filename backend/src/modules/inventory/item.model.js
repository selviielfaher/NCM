const mongoose = require('mongoose')

const itemSchema = new mongoose.Schema(
  {
    sku: { type: String, required: true, unique: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    category: { type: String, default: 'hardware', trim: true, index: true },
    brand: { type: String, default: '', trim: true },
    model: { type: String, default: '', trim: true },
    itemType: {
      type: String,
      enum: ['serialized', 'consumable', 'service'],
      default: 'serialized',
    },
    unit: { type: String, default: 'unit', trim: true },
    recommendedPrice: { type: Number, default: 0, min: 0 },
    averageCost: { type: Number, default: 0, min: 0 },
    defaultWarrantyMonths: { type: Number, default: 12, min: 0 },
    minStock: { type: Number, default: 0, min: 0 },
    description: { type: String, default: '' },
    isActive: { type: Boolean, default: true, index: true },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    collection: 'items',
  },
)

module.exports = mongoose.model('Item', itemSchema)
