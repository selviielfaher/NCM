const mongoose = require('mongoose')

const movementItemSchema = new mongoose.Schema(
  {
    itemId: { type: mongoose.Schema.Types.ObjectId, ref: 'Item', required: true },
    boqId: { type: mongoose.Schema.Types.ObjectId, ref: 'ProjectBoq', default: null },
    qty: { type: Number, required: true },
    unitCost: { type: Number, default: 0 },
    totalCost: { type: Number, default: 0 },
    serialNumbers: [{ type: String, uppercase: true, trim: true }],
  },
  { _id: true },
)

const stockMovementSchema = new mongoose.Schema(
  {
    movementNumber: { type: String, required: true, unique: true, trim: true },
    movementType: {
      type: String,
      enum: ['in_po', 'out_project', 'out_non_project', 'return_project_good', 'return_project_defective', 'adjustment', 'transfer'],
      required: true,
      index: true,
    },
    movementDate: { type: Date, default: Date.now },
    warehouseId: { type: mongoose.Schema.Types.ObjectId, ref: 'Warehouse', required: true, index: true },
    toWarehouseId: { type: mongoose.Schema.Types.ObjectId, ref: 'Warehouse', default: null },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', default: null, index: true },
    outPurpose: {
      type: String,
      enum: ['internal', 'sample_demo', 'warranty_replacement', 'direct_sale', 'other', null],
      default: null,
    },
    recipientName: { type: String, default: '', trim: true },
    purchaseOrderId: { type: mongoose.Schema.Types.ObjectId, ref: 'PurchaseOrder', default: null },
    supplierInvoiceNumber: { type: String, default: '', trim: true },
    items: [movementItemSchema],
    notes: { type: String, default: '' },
    signedDeliveryOrderUrl: { type: String, default: null },
    receivedBy: { type: String, default: '', trim: true },
    deliveredAt: { type: Date, default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  {
    timestamps: true,
    collection: 'stock_movements',
  },
)

module.exports = mongoose.model('StockMovement', stockMovementSchema)
