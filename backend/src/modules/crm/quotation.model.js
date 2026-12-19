const mongoose = require('mongoose')

const quotationItemSchema = new mongoose.Schema(
  {
    itemType: { type: String, enum: ['product', 'service'], default: 'product' },
    itemId: { type: mongoose.Schema.Types.ObjectId, ref: 'Item', default: null },
    sku: { type: String, default: '', trim: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    qty: { type: Number, required: true, min: 1 },
    unit: { type: String, default: 'unit', trim: true },
    unitPrice: { type: Number, required: true, min: 0 },
    discountPercent: { type: Number, default: 0, min: 0, max: 100 },
    lineTotal: { type: Number, required: true, min: 0 },
  },
  { _id: true },
)

const quotationSchema = new mongoose.Schema(
  {
    quotationNumber: { type: String, required: true, unique: true, trim: true },
    baseQuotationNumber: { type: String, required: true, index: true, trim: true },
    revisionNumber: { type: Number, default: 0, min: 0 },
    revisionReason: { type: String, default: '' },
    parentQuotationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Quotation', default: null },
    isLatestRevision: { type: Boolean, default: true, index: true },
    leadId: { type: mongoose.Schema.Types.ObjectId, ref: 'Lead', required: true, index: true },
    clientId: { type: mongoose.Schema.Types.ObjectId, ref: 'Client', required: true, index: true },
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    issueDate: { type: Date, default: Date.now },
    validUntil: { type: Date, required: true },
    status: {
      type: String,
      enum: ['draft', 'pending_approval', 'approved', 'rejected', 'sent', 'accepted', 'expired', 'superseded'],
      default: 'draft',
      index: true,
    },
    items: [quotationItemSchema],
    subtotal: { type: Number, required: true, min: 0 },
    discountAmount: { type: Number, default: 0, min: 0 },
    isTaxInclusive: { type: Boolean, default: false },
    taxPercent: { type: Number, default: 11, min: 0, max: 100 },
    taxAmount: { type: Number, default: 0, min: 0 },
    grandTotal: { type: Number, required: true, min: 0 },
    termsAndConditions: { type: String, default: '' },
    subject: { type: String, default: '', trim: true },
    attentionTo: { type: String, default: '', trim: true },
    projectLocation: { type: String, default: '', trim: true },
    paymentTerms: { type: String, default: '' },
    documentCity: { type: String, default: 'Cibinong', trim: true },
    includeSolutionAttachment: { type: Boolean, default: false },
    solutionAttachmentUrl: { type: String, default: null },
    solutionAttachmentName: { type: String, default: '', trim: true },
    approval: {
      requestedAt: { type: Date, default: null },
      reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      reviewedAt: { type: Date, default: null },
      note: { type: String, default: '' },
    },
    sentAt: { type: Date, default: null },
    acceptedAt: { type: Date, default: null },
    clientPoNumber: { type: String, default: '', trim: true },
    clientPoUrl: { type: String, default: null },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    collection: 'quotations',
  },
)

module.exports = mongoose.model('Quotation', quotationSchema)
