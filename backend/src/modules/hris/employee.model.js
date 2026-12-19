const mongoose = require('mongoose')

const employeeSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    employeeNumber: { type: String, required: true, unique: true, trim: true },
    fullName: { type: String, required: true, trim: true },
    department: {
      type: String,
      enum: ['sales', 'project', 'engineering', 'warehouse', 'finance', 'hr', 'management'],
      required: true,
      index: true,
    },
    position: { type: String, required: true, trim: true },
    employmentType: {
      type: String,
      enum: ['permanent', 'contract', 'probation', 'freelance'],
      default: 'permanent',
    },
    joinDate: { type: Date, required: true },
    resignDate: { type: Date, default: null },
    status: {
      type: String,
      enum: ['active', 'inactive', 'resigned'],
      default: 'active',
      index: true,
    },
    // Data Finansial & Pajak (SENSITIF: strip tanpa hris:employee:read_salary kecuali pemilik)
    baseSalary: { type: Number, default: 0, min: 0 },
    fixedAllowance: { type: Number, default: 0, min: 0 },
    siteAllowancePerDay: { type: Number, default: 0, min: 0 },
    bankName: { type: String, default: '', trim: true },
    bankAccountNumber: { type: String, default: '', trim: true },
    bankAccountHolder: { type: String, default: '', trim: true },
    npwp: { type: String, default: '', trim: true },
    ptkpStatus: { type: String, default: 'TK/0', trim: true },
    bpjsHealthNumber: { type: String, default: '', trim: true },
    bpjsEmploymentNumber: { type: String, default: '', trim: true },
    leaveBalance: { type: Number, default: 12, min: 0 },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'employees' },
)

module.exports = mongoose.model('Employee', employeeSchema)
