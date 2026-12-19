const mongoose = require('mongoose')

const contactSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    role: { type: String, default: '', trim: true },
    phone: { type: String, default: '', trim: true },
    email: { type: String, lowercase: true, trim: true, default: '' },
    isPrimary: { type: Boolean, default: false },
  },
  { _id: true },
)

const clientSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, trim: true },
    companyName: { type: String, required: true, trim: true },
    normalizedCompanyName: { type: String, required: true, index: true },
    industry: { type: String, default: '', trim: true },
    npwp: { type: String, default: '', trim: true, index: true },
    billingAddress: { type: String, default: '' },
    siteAddress: { type: String, default: '' },
    city: { type: String, default: '', trim: true },
    phone: { type: String, default: '', trim: true },
    email: { type: String, lowercase: true, trim: true, default: '' },
    contacts: [contactSchema],
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    notes: { type: String, default: '' },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    collection: 'clients',
  },
)

module.exports = mongoose.model('Client', clientSchema)
