const ProjectBoq = require('./projectBoq.model')
const { assertProjectAccessible } = require('./project.service')
const auditLogService = require('../core/auditLog.service')
const ApiError = require('../../utils/apiError')

const listBoq = async (projectId, actor) => {
  await assertProjectAccessible(projectId, actor)

  return ProjectBoq.find({ projectId, isDeleted: false })
    .populate('itemId', 'sku name unit')
    .sort({ createdAt: 1 })
    .lean()
}

const createBoq = async (projectId, payload, actor, context = {}) => {
  await assertProjectAccessible(projectId, actor)

  const created = await ProjectBoq.create({
    projectId,
    itemType: payload.itemType || 'product',
    itemId: payload.itemId || null,
    itemName: payload.itemName,
    specification: payload.specification || '',
    unit: payload.unit || 'unit',
    plannedQty: payload.plannedQty,
    issuedQty: 0,
    notes: payload.notes || '',
    createdBy: actor.id,
  })

  await auditLogService.record({
    userId: actor.id,
    action: 'CREATE',
    module: 'project',
    entityType: 'ProjectBoq',
    entityId: created._id,
    after: { projectId, itemName: created.itemName, plannedQty: created.plannedQty },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return created.toObject()
}

const updateBoq = async (projectId, id, payload, actor, context = {}) => {
  await assertProjectAccessible(projectId, actor)

  const item = await ProjectBoq.findOne({ _id: id, projectId, isDeleted: false })
  if (!item)
    throw new ApiError(404, 'Item BoQ tidak ditemukan')

  if (payload.plannedQty !== undefined && payload.plannedQty < item.issuedQty)
    throw new ApiError(400, `plannedQty (${payload.plannedQty}) tidak boleh lebih kecil dari issuedQty (${item.issuedQty})`)

  const fields = ['itemType', 'itemId', 'itemName', 'specification', 'unit', 'plannedQty', 'notes']
  for (const field of fields) {
    if (payload[field] !== undefined)
      item[field] = payload[field] === '' ? null : payload[field]
  }

  await item.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'UPDATE',
    module: 'project',
    entityType: 'ProjectBoq',
    entityId: item._id,
    after: { itemName: item.itemName, plannedQty: item.plannedQty },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return item.toObject()
}

const deleteBoq = async (projectId, id, actor, context = {}) => {
  await assertProjectAccessible(projectId, actor)

  const item = await ProjectBoq.findOne({ _id: id, projectId, isDeleted: false })
  if (!item)
    throw new ApiError(404, 'Item BoQ tidak ditemukan')

  if (item.issuedQty > 0)
    throw new ApiError(400, 'Item BoQ tidak dapat dihapus karena sebagian/seluruh barang sudah dikeluarkan ke proyek')

  item.isDeleted = true
  item.deletedAt = new Date()
  await item.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'DELETE',
    module: 'project',
    entityType: 'ProjectBoq',
    entityId: item._id,
    before: { itemName: item.itemName, plannedQty: item.plannedQty },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return { deleted: true }
}

module.exports = {
  listBoq,
  createBoq,
  updateBoq,
  deleteBoq,
}
