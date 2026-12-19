const mongoose = require('mongoose')

const shareholderSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, default: '', lowercase: true, trim: true },
    phone: { type: String, default: '', trim: true },
    identityNumber: { type: String, default: '', trim: true }, // NIK / NPWP
    ownershipPercent: { type: Number, required: true, min: 0, max: 100 },
    paidInCapital: { type: Number, default: 0, min: 0 },
    joinDate: { type: Date, default: Date.now },
    notes: { type: String, default: '', trim: true },
    isActive: { type: Boolean, default: true, index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'shareholders' },
)

module.exports = mongoose.model('Shareholder', shareholderSchema)
