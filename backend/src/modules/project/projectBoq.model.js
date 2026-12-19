const mongoose = require('mongoose')

const projectBoqSchema = new mongoose.Schema(
  {
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    itemType: { type: String, enum: ['product', 'consumable', 'service'], default: 'product' },
    itemId: { type: mongoose.Schema.Types.ObjectId, ref: 'Item', default: null },
    itemName: { type: String, required: true, trim: true },
    specification: { type: String, default: '' },
    unit: { type: String, default: 'unit', trim: true },
    plannedQty: { type: Number, required: true, min: 1 },
    issuedQty: { type: Number, default: 0, min: 0 },
    notes: { type: String, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    collection: 'project_boqs',
  },
)

module.exports = mongoose.model('ProjectBoq', projectBoqSchema)
