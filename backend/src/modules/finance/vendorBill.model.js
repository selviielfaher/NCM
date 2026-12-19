const mongoose = require('mongoose')

const vendorBillSchema = new mongoose.Schema(
  {
    billNumber: { type: String, required: true, unique: true, trim: true },
    billType: {
      type: String,
      enum: ['po_goods', 'subcon_service', 'general_vendor'],
      required: true,
      index: true,
    },
    supplierId: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier', required: true, index: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', default: null, index: true },
    purchaseOrderId: { type: mongoose.Schema.Types.ObjectId, ref: 'PurchaseOrder', default: null },
    supplierInvoiceNumber: { type: String, default: '', trim: true },
    subconSpkNumber: { type: String, default: '', trim: true },
    billDate: { type: Date, default: Date.now },
    dueDate: { type: Date, required: true },
    items: [{
      description: { type: String, required: true },
      qty: { type: Number, required: true, min: 1 },
      unitCost: { type: Number, required: true, min: 0 },
      lineTotal: { type: Number, required: true, min: 0 },
    }],
    subtotal: { type: Number, required: true, min: 0 },
    taxPercent: { type: Number, default: 0, min: 0, max: 100 },
    taxAmount: { type: Number, default: 0, min: 0 },
    pph23Percent: { type: Number, default: 0, min: 0, max: 100 },
    pph23Amount: { type: Number, default: 0, min: 0 },
    grandTotal: { type: Number, required: true, min: 0 },
    paidAmount: { type: Number, default: 0, min: 0 },
    status: {
      type: String,
      enum: ['draft', 'approved', 'partially_paid', 'paid', 'overdue', 'void'],
      default: 'draft',
      index: true,
    },
    attachmentUrl: { type: String, default: null },
    notes: { type: String, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'vendor_bills' },
)

module.exports = mongoose.model('VendorBill', vendorBillSchema)
