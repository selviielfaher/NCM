const mongoose = require('mongoose')

const supplierSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true },
    contactPerson: { type: String, default: '', trim: true },
    phone: { type: String, default: '', trim: true },
    email: { type: String, lowercase: true, trim: true, default: '' },
    address: { type: String, default: '' },
    npwp: { type: String, default: '', trim: true },
    paymentTermsDays: { type: Number, default: 30, min: 0 },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    collection: 'suppliers',
  },
)

module.exports = mongoose.model('Supplier', supplierSchema)
