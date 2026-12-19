const MarketingMaterial = require('./marketingMaterial.model')
const auditLogService = require('../core/auditLog.service')
const ApiError = require('../../utils/apiError')
const { hasPermission } = require('../../middlewares/rbac.middleware')
const { parseListQuery, buildMeta, escapeRegex } = require('../../utils/queryHelper')

const canManageMaterials = actor => hasPermission(actor.permissions, 'crm:marketing_tool:update')

const listMaterials = async (query, actor) => {
  const { page, limit, skip, search, sort } = parseListQuery(query, [
    'createdAt',
    'updatedAt',
    'title',
    'downloadCount',
  ])

  const filter = { isDeleted: false }

  // Tim sales & director hanya melihat materi aktif; admin pengelola bisa melihat semua
  if (!canManageMaterials(actor)) {
    filter.isActive = true
  } else if (query.isActive !== undefined && query.isActive !== '') {
    filter.isActive = query.isActive === 'true' || query.isActive === true
  }

  if (query.category)
    filter.category = query.category

  if (query.tags) {
    const tagList = String(query.tags).split(',').map(t => t.trim()).filter(Boolean)
    if (tagList.length)
      filter.tags = { $in: tagList }
  }

  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i')
    filter.$or = [
      { title: regex },
      { description: regex },
      { version: regex },
      { tags: regex },
    ]
  }

  const [items, total] = await Promise.all([
    MarketingMaterial.find(filter)
      .populate('uploadedBy', 'name email')
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    MarketingMaterial.countDocuments(filter),
  ])

  return {
    items,
    meta: buildMeta({ page, limit, total }),
  }
}

const createMaterial = async (payload, actor, context = {}) => {
  const created = await MarketingMaterial.create({
    ...payload,
    uploadedBy: actor.id,
  })

  await auditLogService.record({
    userId: actor.id,
    action: 'CREATE',
    module: 'crm',
    entityType: 'MarketingMaterial',
    entityId: created._id,
    after: { title: created.title, category: created.category, version: created.version },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return MarketingMaterial.findById(created._id).populate('uploadedBy', 'name email').lean()
}

const updateMaterial = async (id, payload, actor, context = {}) => {
  const material = await MarketingMaterial.findOne({ _id: id, isDeleted: false })
  if (!material)
    throw new ApiError(404, 'Materi marketing tidak ditemukan')

  const before = { title: material.title, version: material.version, isActive: material.isActive }

  const fields = [
    'title',
    'category',
    'description',
    'version',
    'fileUrl',
    'fileName',
    'fileSizeBytes',
    'mimeType',
    'tags',
    'isActive',
  ]
  for (const field of fields) {
    if (payload[field] !== undefined)
      material[field] = payload[field]
  }

  await material.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'UPDATE',
    module: 'crm',
    entityType: 'MarketingMaterial',
    entityId: material._id,
    before,
    after: { title: material.title, version: material.version, isActive: material.isActive },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return MarketingMaterial.findById(material._id).populate('uploadedBy', 'name email').lean()
}

const trackDownload = async (id, actor) => {
  const filter = { _id: id, isDeleted: false }
  if (!canManageMaterials(actor))
    filter.isActive = true

  const updated = await MarketingMaterial.findOneAndUpdate(
    filter,
    { $inc: { downloadCount: 1 } },
    { new: true },
  ).lean()

  if (!updated)
    throw new ApiError(404, 'Materi marketing tidak ditemukan atau tidak aktif')

  return {
    id: updated._id,
    title: updated.title,
    version: updated.version,
    fileUrl: updated.fileUrl,
    fileName: updated.fileName,
    downloadCount: updated.downloadCount,
  }
}

const deleteMaterial = async (id, actor, context = {}) => {
  const material = await MarketingMaterial.findOne({ _id: id, isDeleted: false })
  if (!material)
    throw new ApiError(404, 'Materi marketing tidak ditemukan')

  material.isDeleted = true
  material.isActive = false
  material.deletedAt = new Date()
  await material.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'DELETE',
    module: 'crm',
    entityType: 'MarketingMaterial',
    entityId: material._id,
    before: { title: material.title, version: material.version },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return { deleted: true }
}

module.exports = {
  listMaterials,
  createMaterial,
  updateMaterial,
  trackDownload,
  deleteMaterial,
}
