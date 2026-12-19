const DeletionRequest = require('./deletionRequest.model')
const auditLogService = require('./auditLog.service')
const docNumberGenerator = require('../../utils/docNumberGenerator')
const { runInTransaction } = require('../../utils/transactionHelper')
const ApiError = require('../../utils/apiError')
const { hasPermission } = require('../../middlewares/rbac.middleware')
const { parseListQuery, buildMeta } = require('../../utils/queryHelper')

// Whitelist model yang boleh di-soft-delete lewat approval Delete Request
const ENTITY_MODEL_MAP = {
  Client: () => require('../crm/client.model'),
  Lead: () => require('../crm/lead.model'),
  MarketingMaterial: () => require('../crm/marketingMaterial.model'),
  Project: () => require('../project/project.model'),
  ProjectBoq: () => require('../project/projectBoq.model'),
  Milestone: () => require('../project/milestone.model'),
  Task: () => require('../project/task.model'),
  WorkReport: () => require('../project/workReport.model'),
  Item: () => require('../inventory/item.model'),
  KpiMetric: () => require('../hris/kpiMetric.model'),
}

const listRequests = async (query, actor) => {
  const { page, limit, skip, sort } = parseListQuery(query, ['createdAt', 'status'])
  const filter = {}

  const canApprove = hasPermission(actor.permissions, 'core:delete_request:approve')
  if (!canApprove)
    filter.requestedBy = actor.id

  if (query.status)
    filter.status = query.status
  if (query.module)
    filter.module = query.module

  const [items, total] = await Promise.all([
    DeletionRequest.find(filter)
      .populate('requestedBy', 'name email')
      .populate('reviewedBy', 'name email')
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    DeletionRequest.countDocuments(filter),
  ])

  return { items, meta: buildMeta({ page, limit, total }) }
}

const createRequest = async (payload, actor, context = {}) => {
  const modelLoader = ENTITY_MODEL_MAP[payload.entityType]
  if (!modelLoader)
    throw new ApiError(400, `Tipe entitas ${payload.entityType} tidak mendukung permintaan hapus`)

  const TargetModel = modelLoader()
  const targetDoc = await TargetModel.findOne({ _id: payload.entityId, isDeleted: false }).select('_id').lean()
  if (!targetDoc)
    throw new ApiError(404, 'Data target tidak ditemukan atau sudah dihapus')

  const existingPending = await DeletionRequest.findOne({
    entityType: payload.entityType,
    entityId: payload.entityId,
    status: 'pending',
  }).lean()
  if (existingPending)
    throw new ApiError(409, `Sudah ada permintaan hapus yang menunggu persetujuan (${existingPending.requestNumber})`)

  const requestNumber = await docNumberGenerator.generate('DEL', 'core')
  const created = await DeletionRequest.create({
    requestNumber,
    module: payload.module,
    entityType: payload.entityType,
    entityId: payload.entityId,
    entityLabel: payload.entityLabel,
    reason: payload.reason,
    requestedBy: actor.id,
    status: 'pending',
  })

  await auditLogService.record({
    userId: actor.id,
    action: 'CREATE',
    module: 'core',
    entityType: 'DeletionRequest',
    entityId: created._id,
    after: { requestNumber, target: `${payload.entityType}:${payload.entityLabel}`, reason: payload.reason },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return DeletionRequest.findById(created._id)
    .populate('requestedBy', 'name email')
    .lean()
}

const approveRequest = async (id, { reviewNote = '' }, actor, context = {}) => {
  const updatedId = await runInTransaction(async session => {
    const opts = session ? { session } : {}
    const reqDoc = await DeletionRequest.findById(id, null, opts)
    if (!reqDoc)
      throw new ApiError(404, 'Permintaan hapus tidak ditemukan')
    if (reqDoc.status !== 'pending')
      throw new ApiError(400, 'Hanya permintaan berstatus pending yang dapat diproses')

    const modelLoader = ENTITY_MODEL_MAP[reqDoc.entityType]
    if (!modelLoader)
      throw new ApiError(400, `Tipe entitas ${reqDoc.entityType} tidak valid`)

    const TargetModel = modelLoader()
    await TargetModel.updateOne(
      { _id: reqDoc.entityId, isDeleted: false },
      { $set: { isDeleted: true, deletedAt: new Date() } },
      opts,
    )

    reqDoc.status = 'approved'
    reqDoc.reviewedBy = actor.id
    reqDoc.reviewedAt = new Date()
    reqDoc.reviewNote = reviewNote
    await reqDoc.save(opts)

    return reqDoc._id
  })

  const finalDoc = await DeletionRequest.findById(updatedId)
    .populate('requestedBy', 'name email')
    .populate('reviewedBy', 'name email')
    .lean()

  await auditLogService.record({
    userId: actor.id,
    action: 'DELETE',
    module: finalDoc.module,
    entityType: finalDoc.entityType,
    entityId: finalDoc.entityId,
    after: { approvedViaRequest: finalDoc.requestNumber, reviewNote },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return finalDoc
}

const rejectRequest = async (id, { reviewNote = '' }, actor, context = {}) => {
  const reqDoc = await DeletionRequest.findById(id)
  if (!reqDoc)
    throw new ApiError(404, 'Permintaan hapus tidak ditemukan')
  if (reqDoc.status !== 'pending')
    throw new ApiError(400, 'Hanya permintaan berstatus pending yang dapat ditolak')

  reqDoc.status = 'rejected'
  reqDoc.reviewedBy = actor.id
  reqDoc.reviewedAt = new Date()
  reqDoc.reviewNote = reviewNote
  await reqDoc.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'REJECT',
    module: 'core',
    entityType: 'DeletionRequest',
    entityId: reqDoc._id,
    after: { status: 'rejected', reviewNote },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return DeletionRequest.findById(reqDoc._id)
    .populate('requestedBy', 'name email')
    .populate('reviewedBy', 'name email')
    .lean()
}

module.exports = {
  listRequests,
  createRequest,
  approveRequest,
  rejectRequest,
}
