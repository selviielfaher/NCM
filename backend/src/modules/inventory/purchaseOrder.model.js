const mongoose = require('mongoose')

const poItemSchema = new mongoose.Schema(
  {
    itemId: { type: mongoose.Schema.Types.ObjectId, ref: 'Item', required: true },
    qtyOrdered: { type: Number, required: true, min: 1 },
    qtyReceived: { type: Number, default: 0, min: 0 },
    unitCost: { type: Number, required: true, min: 0 },
    lineTotal: { type: Number, required: true, min: 0 },
  },
  { _id: true },
)

const purchaseOrderSchema = new mongoose.Schema(
  {
    poNumber: { type: String, required: true, unique: true, trim: true },
    supplierId: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier', required: true, index: true },
    warehouseId: { type: mongoose.Schema.Types.ObjectId, ref: 'Warehouse', required: true },
    orderDate: { type: Date, default: Date.now },
    expectedDate: { type: Date, default: null },
    status: {
      type: String,
      enum: ['draft', 'pending_approval', 'approved', 'rejected', 'partially_received', 'received', 'cancelled'],
      default: 'draft',
      index: true,
    },
    items: [poItemSchema],
    subtotal: { type: Number, default: 0 },
    taxPercent: { type: Number, default: 11, min: 0, max: 100 },
    taxAmount: { type: Number, default: 0 },
    grandTotal: { type: Number, default: 0 },
    approval: {
      requestedAt: { type: Date, default: null },
      reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      reviewedAt: { type: Date, default: null },
      note: { type: String, default: '' },
    },
    notes: { type: String, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    collection: 'purchase_orders',
  },
)

module.exports = mongoose.model('PurchaseOrder', purchaseOrderSchema)
