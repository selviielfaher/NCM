const Item = require('./item.model')
const auditLogService = require('../core/auditLog.service')
const ApiError = require('../../utils/apiError')
const { hasPermission } = require('../../middlewares/rbac.middleware')
const { parseListQuery, buildMeta, escapeRegex } = require('../../utils/queryHelper')

const canReadCost = actor => hasPermission(actor.permissions, 'inventory:cost:read')

const sanitizeItem = (item, includeCost) => {
  if (!item)
    return null
  const obj = typeof item.toObject === 'function' ? item.toObject() : { ...item }
  if (!includeCost)
    delete obj.averageCost

  return obj
}

const listItems = async (query, actor) => {
  const { page, limit, skip, search, sort } = parseListQuery(query, [
    'createdAt',
    'sku',
    'name',
    'recommendedPrice',
    'category',
  ])

  const filter = { isDeleted: false }

  if (query.category)
    filter.category = query.category
  if (query.itemType)
    filter.itemType = query.itemType
  if (query.isActive !== undefined && query.isActive !== '')
    filter.isActive = query.isActive === 'true' || query.isActive === true

  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i')
    filter.$or = [
      { sku: regex },
      { name: regex },
      { brand: regex },
      { model: regex },
      { description: regex },
    ]
  }

  const [rawItems, total] = await Promise.all([
    Item.find(filter).sort(sort).skip(skip).limit(limit).lean(),
    Item.countDocuments(filter),
  ])

  const includeCost = canReadCost(actor)
  const items = rawItems.map(item => sanitizeItem(item, includeCost))

  return {
    items,
    meta: buildMeta({ page, limit, total }),
  }
}

const getItemById = async (id, actor) => {
  const item = await Item.findOne({ _id: id, isDeleted: false }).lean()
  if (!item)
    throw new ApiError(404, 'Produk / item tidak ditemukan')

  return sanitizeItem(item, canReadCost(actor))
}

const createItem = async (payload, actor, context = {}) => {
  const sku = payload.sku.toUpperCase()
  const existing = await Item.findOne({ sku, isDeleted: false }).lean()
  if (existing)
    throw new ApiError(409, `SKU "${sku}" sudah terdaftar di katalog`)

  const createPayload = { ...payload, sku }
  if (!canReadCost(actor))
    delete createPayload.averageCost

  const created = await Item.create(createPayload)

  await auditLogService.record({
    userId: actor.id,
    action: 'CREATE',
    module: 'inventory',
    entityType: 'Item',
    entityId: created._id,
    after: { sku: created.sku, name: created.name, recommendedPrice: created.recommendedPrice },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return sanitizeItem(created, canReadCost(actor))
}

const updateItem = async (id, payload, actor, context = {}) => {
  const item = await Item.findOne({ _id: id, isDeleted: false })
  if (!item)
    throw new ApiError(404, 'Produk / item tidak ditemukan')

  if (payload.sku && payload.sku.toUpperCase() !== item.sku) {
    const dup = await Item.findOne({
      sku: payload.sku.toUpperCase(),
      isDeleted: false,
      _id: { $ne: id },
    }).lean()
    if (dup)
      throw new ApiError(409, `SKU "${payload.sku.toUpperCase()}" sudah digunakan item lain`)
    item.sku = payload.sku.toUpperCase()
  }

  const before = { sku: item.sku, name: item.name, recommendedPrice: item.recommendedPrice }

  const fields = [
    'name',
    'category',
    'brand',
    'model',
    'itemType',
    'unit',
    'recommendedPrice',
    'defaultWarrantyMonths',
    'minStock',
    'description',
    'isActive',
  ]
  for (const field of fields) {
    if (payload[field] !== undefined)
      item[field] = payload[field]
  }

  if (payload.averageCost !== undefined && canReadCost(actor))
    item.averageCost = payload.averageCost

  await item.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'UPDATE',
    module: 'inventory',
    entityType: 'Item',
    entityId: item._id,
    before,
    after: { sku: item.sku, name: item.name, recommendedPrice: item.recommendedPrice },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return sanitizeItem(item, canReadCost(actor))
}

const deleteItem = async (id, actor, context = {}) => {
  const item = await Item.findOne({ _id: id, isDeleted: false })
  if (!item)
    throw new ApiError(404, 'Produk / item tidak ditemukan')

  item.isDeleted = true
  item.isActive = false
  item.deletedAt = new Date()
  await item.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'DELETE',
    module: 'inventory',
    entityType: 'Item',
    entityId: item._id,
    before: { sku: item.sku, name: item.name },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return { deleted: true }
}

module.exports = {
  listItems,
  getItemById,
  createItem,
  updateItem,
  deleteItem,
}
