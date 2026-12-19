const mongoose = require('mongoose')

const warehouseSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    address: { type: String, default: '' },
    picUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    isPrimary: { type: Boolean, default: false },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    collection: 'warehouses',
  },
)

module.exports = mongoose.model('Warehouse', warehouseSchema)
