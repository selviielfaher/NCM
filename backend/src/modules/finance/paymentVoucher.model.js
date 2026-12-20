const mongoose = require('mongoose')

const voucherItemSchema = new mongoose.Schema(
  {
    sourceType: {
      type: String,
      enum: ['vendor_bill', 'expense', 'cash_advance', 'tax_payment', 'other'],
      required: true,
    },
    sourceId: { type: mongoose.Schema.Types.ObjectId, default: null },
    referenceNumber: { type: String, default: '', trim: true },
    accountId: { type: mongoose.Schema.Types.ObjectId, ref: 'ChartOfAccount', default: null },
    description: { type: String, required: true, trim: true },
    amount: { type: Number, required: true, min: 1 },
  },
  { _id: true },
)

const paymentVoucherSchema = new mongoose.Schema(
  {
    voucherNumber: { type: String, required: true, unique: true, trim: true },
    voucherDate: { type: Date, default: Date.now, index: true },
    payeeName: { type: String, required: true, trim: true },
    payeeBankInfo: { type: String, default: '', trim: true },
    paymentMethod: {
      type: String,
      enum: ['bank_transfer', 'cash', 'giro', 'virtual_account'],
      default: 'bank_transfer',
    },
    bankAccountId: { type: mongoose.Schema.Types.ObjectId, ref: 'ChartOfAccount', default: null },
    items: { type: [voucherItemSchema], required: true },
    totalAmount: { type: Number, required: true, min: 1 },
    status: {
      type: String,
      enum: ['pending_approval', 'approved', 'paid', 'rejected'],
      default: 'pending_approval',
      index: true,
    },
    notes: { type: String, default: '', trim: true },
    preparedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    approvedAt: { type: Date, default: null },
    paidBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    paidAt: { type: Date, default: null },
    rejectedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    rejectedAt: { type: Date, default: null },
    rejectionNote: { type: String, default: '' },
    transferReference: { type: String, default: '', trim: true },
    transferReceiptUrl: { type: String, default: null },
    journalEntryId: { type: mongoose.Schema.Types.ObjectId, ref: 'JournalEntry', default: null },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'payment_vouchers' },
)

module.exports = mongoose.model('PaymentVoucher', paymentVoucherSchema)
