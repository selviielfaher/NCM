const mongoose = require('mongoose')

const invoiceSchema = new mongoose.Schema(
  {
    invoiceNumber: { type: String, required: true, unique: true, trim: true },
    clientId: { type: mongoose.Schema.Types.ObjectId, ref: 'Client', required: true, index: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', default: null, index: true },
    milestoneId: { type: mongoose.Schema.Types.ObjectId, ref: 'Milestone', default: null },
    issueDate: { type: Date, default: Date.now },
    dueDate: { type: Date, required: true },
    items: [{
      description: { type: String, required: true },
      qty: { type: Number, required: true, min: 1 },
      unitPrice: { type: Number, required: true, min: 0 },
      lineTotal: { type: Number, required: true, min: 0 },
    }],
    subtotal: { type: Number, required: true, min: 0 },
    discountAmount: { type: Number, default: 0, min: 0 },
    taxPercent: { type: Number, default: 11, min: 0, max: 100 },
    taxAmount: { type: Number, default: 0, min: 0 },
    pph23Percent: { type: Number, default: 0, min: 0, max: 100 },
    pph23Amount: { type: Number, default: 0, min: 0 },
    grandTotal: { type: Number, required: true, min: 0 },
    paidAmount: { type: Number, default: 0, min: 0 },
    status: {
      type: String,
      enum: ['draft', 'sent', 'partially_paid', 'paid', 'overdue', 'void'],
      default: 'draft',
      index: true,
    },
    notes: { type: String, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'invoices' },
)

module.exports = mongoose.model('Invoice', invoiceSchema)
