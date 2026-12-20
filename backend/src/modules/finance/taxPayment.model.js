const mongoose = require('mongoose')

const taxPaymentSchema = new mongoose.Schema(
  {
    taxNumber: { type: String, required: true, unique: true, trim: true },
    taxType: {
      type: String,
      enum: ['ppn_invoice', 'ppn_masa', 'pph21', 'pph23'],
      required: true,
      index: true,
    },
    taxPeriod: { type: String, required: true, trim: true, index: true }, // Format: YYYY-MM
    invoiceIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Invoice' }],
    ppnOutputAmount: { type: Number, default: 0, min: 0 },
    ppnInputAmount: { type: Number, default: 0, min: 0 },
    netPayableAmount: { type: Number, required: true, min: 0 },
    ebillingCode: { type: String, default: '', trim: true },
    ntpn: { type: String, default: '', trim: true },
    paymentDate: { type: Date, default: null },
    bankAccountId: { type: mongoose.Schema.Types.ObjectId, ref: 'ChartOfAccount', default: null },
    receiptUrl: { type: String, default: null },
    notes: { type: String, default: '', trim: true },
    status: {
      type: String,
      enum: ['pending_approval', 'approved', 'paid', 'rejected'],
      default: 'pending_approval',
      index: true,
    },
    requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    approvedAt: { type: Date, default: null },
    paidBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    paidAt: { type: Date, default: null },
    rejectedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    rejectedAt: { type: Date, default: null },
    rejectionNote: { type: String, default: '' },
    journalEntryId: { type: mongoose.Schema.Types.ObjectId, ref: 'JournalEntry', default: null },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'tax_payments' },
)

module.exports = mongoose.model('TaxPayment', taxPaymentSchema)
