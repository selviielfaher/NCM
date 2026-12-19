const mongoose = require('mongoose')

const paymentSchema = new mongoose.Schema(
  {
    paymentNumber: { type: String, required: true, unique: true, trim: true },
    paymentDirection: { type: String, enum: ['in_ar', 'out_ap'], required: true },
    invoiceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Invoice', default: null, index: true },
    vendorBillId: { type: mongoose.Schema.Types.ObjectId, ref: 'VendorBill', default: null, index: true },
    paymentDate: { type: Date, default: Date.now },
    amount: { type: Number, required: true, min: 1 },
    method: { type: String, enum: ['bank_transfer', 'cash', 'check', 'other'], default: 'bank_transfer' },
    bankAccountId: { type: mongoose.Schema.Types.ObjectId, ref: 'ChartOfAccount', required: true },
    referenceNo: { type: String, default: '', trim: true },
    proofUrl: { type: String, default: null },
    notes: { type: String, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true, collection: 'payments' },
)

module.exports = mongoose.model('Payment', paymentSchema)
