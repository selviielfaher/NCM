const mongoose = require('mongoose')

const serialHistorySchema = new mongoose.Schema(
  {
    eventType: {
      type: String,
      enum: [
        'grn_in',
        'stock_out_project',
        'stock_out_non_project',
        'return_good',
        'return_defective',
        'rma_sent',
        'rma_resolved',
        'replacement_issued',
        'transfer',
        'adjustment',
      ],
      required: true,
    },
    eventDate: { type: Date, default: Date.now },
    referenceNumber: { type: String, default: '' },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', default: null },
    warehouseId: { type: mongoose.Schema.Types.ObjectId, ref: 'Warehouse', default: null },
    relatedSerialId: { type: mongoose.Schema.Types.ObjectId, ref: 'ItemSerial', default: null },
    notes: { type: String, default: '' },
    performedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { _id: true },
)

const itemSerialSchema = new mongoose.Schema(
  {
    itemId: { type: mongoose.Schema.Types.ObjectId, ref: 'Item', required: true, index: true },
    serialNumber: { type: String, required: true, unique: true, uppercase: true, trim: true },
    warehouseId: { type: mongoose.Schema.Types.ObjectId, ref: 'Warehouse', default: null },
    currentProjectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', default: null, index: true },
    status: {
      type: String,
      enum: ['in_stock', 'issued_to_project', 'issued_non_project', 'returned_good', 'defective', 'rma_in_progress', 'replaced', 'scrapped'],
      default: 'in_stock',
      index: true,
    },
    replacesSerialId: { type: mongoose.Schema.Types.ObjectId, ref: 'ItemSerial', default: null },
    replacedBySerialId: { type: mongoose.Schema.Types.ObjectId, ref: 'ItemSerial', default: null },
    purchaseOrderId: { type: mongoose.Schema.Types.ObjectId, ref: 'PurchaseOrder', default: null },
    warrantyEndDate: { type: Date, default: null },
    history: [serialHistorySchema],
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    collection: 'item_serials',
  },
)

module.exports = mongoose.model('ItemSerial', itemSerialSchema)
