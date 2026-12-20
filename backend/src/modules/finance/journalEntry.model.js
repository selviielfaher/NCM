const mongoose = require('mongoose')

const journalLineSchema = new mongoose.Schema(
  {
    accountId: { type: mongoose.Schema.Types.ObjectId, ref: 'ChartOfAccount', required: true },
    debit: { type: Number, default: 0, min: 0 },
    credit: { type: Number, default: 0, min: 0 },
    memo: { type: String, default: '' },
  },
  { _id: true },
)

const journalEntrySchema = new mongoose.Schema(
  {
    journalNumber: { type: String, required: true, unique: true, trim: true },
    entryDate: { type: Date, required: true, default: Date.now },
    referenceType: {
      type: String,
      enum: [
        'manual',
        'invoice',
        'payment_ar',
        'vendor_bill',
        'payment_ap',
        'cash_advance',
        'cash_advance_settlement',
        'expense',
        'petty_cash_topup',
        'petty_cash_expense',
        'inventory_hpp',
        'commission',
        'payroll',
        'bank_transfer',
        'reversal',
      ],
      default: 'manual',
    },
    referenceId: { type: mongoose.Schema.Types.ObjectId, default: null },
    reversedJournalId: { type: mongoose.Schema.Types.ObjectId, ref: 'JournalEntry', default: null },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', default: null, index: true },
    description: { type: String, required: true, trim: true },
    lines: [journalLineSchema],
    totalDebit: { type: Number, required: true },
    totalCredit: { type: Number, required: true },
    status: { type: String, enum: ['draft', 'posted', 'void'], default: 'posted' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true, collection: 'journal_entries' },
)

module.exports = mongoose.model('JournalEntry', journalEntrySchema)
