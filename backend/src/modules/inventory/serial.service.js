const ItemSerial = require('./itemSerial.model')
const StockBalance = require('./stockBalance.model')
const auditLogService = require('../core/auditLog.service')
const { runInTransaction } = require('../../utils/transactionHelper')
const ApiError = require('../../utils/apiError')
const { parseListQuery, buildMeta, escapeRegex } = require('../../utils/queryHelper')

const listSerials = async query => {
  const { page, limit, skip, search, sort } = parseListQuery(query, ['createdAt', 'serialNumber', 'warrantyEndDate'])
  const filter = { isDeleted: false }

  if (query.status)
    filter.status = query.status
  if (query.itemId)
    filter.itemId = query.itemId
  if (query.warehouseId)
    filter.warehouseId = query.warehouseId
  if (query.projectId)
    filter.currentProjectId = query.projectId
  if (search)
    filter.serialNumber = new RegExp(escapeRegex(search), 'i')

  const [items, total] = await Promise.all([
    ItemSerial.find(filter)
      .populate('itemId', 'sku name brand model unit')
      .populate('warehouseId', 'code name')
      .populate('currentProjectId', 'projectNumber name')
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    ItemSerial.countDocuments(filter),
  ])

  return { items, meta: buildMeta({ page, limit, total }) }
}

const getSerialHistory = async serialNumber => {
  const sn = String(serialNumber).trim().toUpperCase()
  const serial = await ItemSerial.findOne({ serialNumber: sn, isDeleted: false })
    .populate('itemId', 'sku name brand model category unit defaultWarrantyMonths')
    .populate('warehouseId', 'code name')
    .populate('currentProjectId', 'projectNumber name')
    .populate('purchaseOrderId', 'poNumber orderDate')
    .populate('replacesSerialId', 'serialNumber status')
    .populate('replacedBySerialId', 'serialNumber status')
    .populate('history.projectId', 'projectNumber name')
    .populate('history.warehouseId', 'code name')
    .populate('history.relatedSerialId', 'serialNumber')
    .populate('history.performedBy', 'name email')
    .lean()

  if (!serial)
    throw new ApiError(404, `Serial Number "${sn}" tidak ditemukan`)

  return serial
}

const replaceSerial = async (id, { replacementSerialNumber, notes = '' }, actor, context = {}) => {
  const result = await runInTransaction(async session => {
    const opts = session ? { session } : {}
    const oldSerial = await ItemSerial.findOne({ _id: id, isDeleted: false }, null, opts)
    if (!oldSerial)
      throw new ApiError(404, 'Unit Serial Number asal tidak ditemukan')

    if (!['defective', 'rma_in_progress', 'issued_to_project'].includes(oldSerial.status))
      throw new ApiError(400, `Unit dengan status "${oldSerial.status}" tidak dapat diproses penggantian RMA`)

    const newSn = String(replacementSerialNumber).trim().toUpperCase()
    const newSerial = await ItemSerial.findOne(
      { serialNumber: newSn, itemId: oldSerial.itemId, status: 'in_stock', isDeleted: false },
      null,
      opts,
    )
    if (!newSerial)
      throw new ApiError(404, `Unit pengganti "${newSn}" tidak ditemukan atau tidak berstatus in_stock untuk item yang sama`)

    const balance = await StockBalance.findOne(
      { itemId: newSerial.itemId, warehouseId: newSerial.warehouseId },
      null,
      opts,
    )
    if (!balance || balance.qtyOnHand < 1)
      throw new ApiError(400, 'Saldo stok gudang unit pengganti tidak mencukupi')

    // Kurangi stok gudang unit pengganti
    balance.qtyOnHand -= 1
    await balance.save(opts)

    // Update tautan & status pada kedua serial
    oldSerial.status = 'replaced'
    oldSerial.replacedBySerialId = newSerial._id
    oldSerial.history.push({
      eventType: 'replacement_issued',
      eventDate: new Date(),
      referenceNumber: `RMA -> ${newSerial.serialNumber}`,
      projectId: oldSerial.currentProjectId,
      warehouseId: oldSerial.warehouseId,
      relatedSerialId: newSerial._id,
      notes: notes || `Digantikan oleh unit baru ${newSerial.serialNumber}`,
      performedBy: actor.id,
    })
    await oldSerial.save(opts)

    newSerial.status = 'issued_to_project'
    newSerial.currentProjectId = oldSerial.currentProjectId
    newSerial.replacesSerialId = oldSerial._id
    newSerial.history.push({
      eventType: 'replacement_issued',
      eventDate: new Date(),
      referenceNumber: `RMA <- ${oldSerial.serialNumber}`,
      projectId: oldSerial.currentProjectId,
      warehouseId: newSerial.warehouseId,
      relatedSerialId: oldSerial._id,
      notes: notes || `Unit pengganti untuk SN rusak ${oldSerial.serialNumber}`,
      performedBy: actor.id,
    })
    await newSerial.save(opts)

    return {
      oldSerialNumber: oldSerial.serialNumber,
      newSerialNumber: newSerial.serialNumber,
    }
  })

  await auditLogService.record({
    userId: actor.id,
    action: 'CREATE',
    module: 'inventory',
    entityType: 'RmaReplacement',
    entityId: id,
    after: result,
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return getSerialHistory(result.oldSerialNumber)
}

const getSerialsForLabels = async serialNumbers => {
  const normalized = serialNumbers.map(s => String(s).trim().toUpperCase())
  const docs = await ItemSerial.find({ serialNumber: { $in: normalized }, isDeleted: false })
    .populate('itemId', 'sku name brand model')
    .lean()

  if (!docs.length)
    throw new ApiError(404, 'Tidak ada Serial Number yang ditemukan untuk dicetak')

  return docs
}

module.exports = {
  listSerials,
  getSerialHistory,
  replaceSerial,
  getSerialsForLabels,
}
