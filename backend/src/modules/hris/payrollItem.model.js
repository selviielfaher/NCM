const mongoose = require('mongoose')

const payrollItemSchema = new mongoose.Schema(
  {
    payrollId: { type: mongoose.Schema.Types.ObjectId, ref: 'Payroll', required: true, index: true },
    employeeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // Komponen Pendapatan (+)
    baseSalary: { type: Number, default: 0, min: 0 },
    fixedAllowance: { type: Number, default: 0, min: 0 },
    siteAllowanceTotal: { type: Number, default: 0, min: 0 },
    overtimePay: { type: Number, default: 0, min: 0 },
    commissionTotal: { type: Number, default: 0, min: 0 },
    commissionIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'ProjectCommission' }],
    otherEarnings: { type: Number, default: 0, min: 0 },
    grossPay: { type: Number, default: 0, min: 0 },
    // Komponen Potongan (-)
    cashAdvanceDeduction: { type: Number, default: 0, min: 0 },
    cashAdvanceIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'CashAdvance' }],
    unpaidLeaveDeduction: { type: Number, default: 0, min: 0 },
    bpjsDeduction: { type: Number, default: 0, min: 0 },
    taxPph21: { type: Number, default: 0, min: 0 },
    otherDeductions: { type: Number, default: 0, min: 0 },
    totalDeductions: { type: Number, default: 0, min: 0 },
    // Gaji Bersih
    netPay: { type: Number, default: 0 },
    notes: { type: String, default: '' },
  },
  { timestamps: true, collection: 'payroll_items' },
)

payrollItemSchema.index({ payrollId: 1, employeeId: 1 }, { unique: true })

module.exports = mongoose.model('PayrollItem', payrollItemSchema)
