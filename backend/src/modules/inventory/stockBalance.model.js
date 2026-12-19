const mongoose = require('mongoose')

const stockBalanceSchema = new mongoose.Schema(
  {
    itemId: { type: mongoose.Schema.Types.ObjectId, ref: 'Item', required: true, index: true },
    warehouseId: { type: mongoose.Schema.Types.ObjectId, ref: 'Warehouse', required: true, index: true },
    qtyOnHand: { type: Number, default: 0, min: 0 },
    qtyDefective: { type: Number, default: 0, min: 0 },
  },
  {
    timestamps: true,
    collection: 'stock_balances',
  },
)

stockBalanceSchema.index({ itemId: 1, warehouseId: 1 }, { unique: true })

module.exports = mongoose.model('StockBalance', stockBalanceSchema)
