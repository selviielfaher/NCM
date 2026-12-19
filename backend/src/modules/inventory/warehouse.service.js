const Warehouse = require('./warehouse.model')
const StockBalance = require('./stockBalance.model')
const auditLogService = require('../core/auditLog.service')
const ApiError = require('../../utils/apiError')
const { hasPermission } = require('../../middlewares/rbac.middleware')

const listWarehouses = async () => {
  return Warehouse.find({ isDeleted: false })
    .populate('picUserId', 'name email')
    .sort({ isPrimary: -1, code: 1 })
    .lean()
}

const createWarehouse = async (payload, actor, context = {}) => {
  const code = payload.code.toUpperCase()
  const existing = await Warehouse.findOne({ code, isDeleted: false }).lean()
  if (existing)
    throw new ApiError(409, `Kode gudang "${code}" sudah terdaftar`)

  if (payload.isPrimary)
    await Warehouse.updateMany({ isDeleted: false }, { $set: { isPrimary: false } })

  const created = await Warehouse.create({
    ...payload,
    code,
    picUserId: payload.picUserId || null,
  })

  await auditLogService.record({
    userId: actor.id,
    action: 'CREATE',
    module: 'inventory',
    entityType: 'Warehouse',
    entityId: created._id,
    after: { code: created.code, name: created.name },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return Warehouse.findById(created._id).populate('picUserId', 'name email').lean()
}

const updateWarehouse = async (id, payload, actor, context = {}) => {
  const wh = await Warehouse.findOne({ _id: id, isDeleted: false })
  if (!wh)
    throw new ApiError(404, 'Gudang tidak ditemukan')

  if (payload.isPrimary)
    await Warehouse.updateMany({ _id: { $ne: id }, isDeleted: false }, { $set: { isPrimary: false } })

  const fields = ['code', 'name', 'address', 'picUserId', 'isPrimary']
  for (const field of fields) {
    if (payload[field] !== undefined)
      wh[field] = payload[field] === '' ? null : payload[field]
  }
  await wh.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'UPDATE',
    module: 'inventory',
    entityType: 'Warehouse',
    entityId: wh._id,
    after: { code: wh.code, name: wh.name },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return Warehouse.findById(wh._id).populate('picUserId', 'name email').lean()
}

const listStockBalances = async (query, actor) => {
  const filter = {}
  if (query.warehouseId)
    filter.warehouseId = query.warehouseId
  if (query.itemId)
    filter.itemId = query.itemId

  const includeCost = hasPermission(actor.permissions, 'inventory:cost:read')

  const balances = await StockBalance.find(filter)
    .populate({
      path: 'itemId',
      match: { isDeleted: false },
      select: includeCost
        ? 'sku name category unit itemType minStock averageCost recommendedPrice'
        : 'sku name category unit itemType minStock recommendedPrice',
    })
    .populate({
      path: 'warehouseId',
      match: { isDeleted: false },
      select: 'code name',
    })
    .lean()

  let result = balances
    .filter(b => b.itemId && b.warehouseId)
    .map(b => ({
      ...b,
      isLowStock: b.qtyOnHand <= (b.itemId.minStock || 0),
    }))

  if (query.lowStockOnly === 'true')
    result = result.filter(b => b.isLowStock)

  return result
}

module.exports = {
  listWarehouses,
  createWarehouse,
  updateWarehouse,
  listStockBalances,
}
