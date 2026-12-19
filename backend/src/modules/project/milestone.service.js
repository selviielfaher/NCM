const Milestone = require('./milestone.model')
const Project = require('./project.model')
const { assertProjectAccessible, canReadFinancial } = require('./project.service')
const auditLogService = require('../core/auditLog.service')
const ApiError = require('../../utils/apiError')

const sanitizeMilestone = (doc, includeFinancial) => {
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc }
  if (!includeFinancial)
    delete obj.billingAmount
  return obj
}

const recalculateProjectProgress = async projectId => {
  const milestones = await Milestone.find({ projectId, isDeleted: false }).select('weightPercent status').lean()
  const completedWeight = milestones
    .filter(m => m.status === 'completed')
    .reduce((sum, m) => sum + (Number(m.weightPercent) || 0), 0)

  const progressPercent = Math.min(100, Math.max(0, Math.round(completedWeight)))
  await Project.updateOne({ _id: projectId }, { $set: { progressPercent } })
  return progressPercent
}

const validateTotalWeight = async (projectId, newWeight, excludeId = null) => {
  const filter = { projectId, isDeleted: false }
  if (excludeId)
    filter._id = { $ne: excludeId }

  const existing = await Milestone.find(filter).select('weightPercent').lean()
  const used = existing.reduce((sum, m) => sum + (Number(m.weightPercent) || 0), 0)
  if (used + Number(newWeight) > 100)
    throw new ApiError(400, `Total bobot milestone melebihi 100% (terpakai ${used}%, sisa ${100 - used}%)`)
}

const listMilestones = async (projectId, actor) => {
  await assertProjectAccessible(projectId, actor)

  const items = await Milestone.find({ projectId, isDeleted: false })
    .sort({ sortOrder: 1, createdAt: 1 })
    .lean()

  const includeFinancial = canReadFinancial(actor)
  return items.map(m => sanitizeMilestone(m, includeFinancial))
}

const createMilestone = async (projectId, payload, actor, context = {}) => {
  const project = await assertProjectAccessible(projectId, actor)
  await validateTotalWeight(projectId, payload.weightPercent || 0)

  let billingAmount = Number(payload.billingAmount) || 0
  if (payload.isBillable && billingAmount === 0 && payload.billingPercent > 0)
    billingAmount = Math.round((payload.billingPercent / 100) * (project.contractValue || 0))

  const created = await Milestone.create({
    projectId,
    title: payload.title,
    description: payload.description || '',
    dueDate: payload.dueDate || null,
    weightPercent: payload.weightPercent || 0,
    isBillable: Boolean(payload.isBillable),
    billingPercent: payload.billingPercent || 0,
    billingAmount,
    status: payload.status || 'pending',
    completedAt: payload.status === 'completed' ? new Date() : null,
    sortOrder: payload.sortOrder || 0,
  })

  await recalculateProjectProgress(projectId)

  await auditLogService.record({
    userId: actor.id,
    action: 'CREATE',
    module: 'project',
    entityType: 'Milestone',
    entityId: created._id,
    after: { projectId, title: created.title, weightPercent: created.weightPercent },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return sanitizeMilestone(created, canReadFinancial(actor))
}

const updateMilestone = async (projectId, id, payload, actor, context = {}) => {
  const project = await assertProjectAccessible(projectId, actor)

  const milestone = await Milestone.findOne({ _id: id, projectId, isDeleted: false })
  if (!milestone)
    throw new ApiError(404, 'Milestone tidak ditemukan')

  if (payload.weightPercent !== undefined)
    await validateTotalWeight(projectId, payload.weightPercent, id)

  const fields = ['title', 'description', 'dueDate', 'weightPercent', 'isBillable', 'billingPercent', 'status', 'sortOrder']
  for (const field of fields) {
    if (payload[field] !== undefined)
      milestone[field] = payload[field] === '' ? null : payload[field]
  }

  if (payload.billingAmount !== undefined && canReadFinancial(actor)) {
    milestone.billingAmount = payload.billingAmount
  } else if (milestone.isBillable && (!milestone.billingAmount || milestone.billingAmount === 0) && milestone.billingPercent > 0) {
    milestone.billingAmount = Math.round((milestone.billingPercent / 100) * (project.contractValue || 0))
  }

  if (milestone.status === 'completed' && !milestone.completedAt)
    milestone.completedAt = new Date()
  else if (milestone.status !== 'completed')
    milestone.completedAt = null

  await milestone.save()
  await recalculateProjectProgress(projectId)

  await auditLogService.record({
    userId: actor.id,
    action: 'UPDATE',
    module: 'project',
    entityType: 'Milestone',
    entityId: milestone._id,
    after: { title: milestone.title, status: milestone.status, weightPercent: milestone.weightPercent },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return sanitizeMilestone(milestone, canReadFinancial(actor))
}

const deleteMilestone = async (projectId, id, actor, context = {}) => {
  await assertProjectAccessible(projectId, actor)

  const milestone = await Milestone.findOne({ _id: id, projectId, isDeleted: false })
  if (!milestone)
    throw new ApiError(404, 'Milestone tidak ditemukan')

  milestone.isDeleted = true
  milestone.deletedAt = new Date()
  await milestone.save()
  await recalculateProjectProgress(projectId)

  await auditLogService.record({
    userId: actor.id,
    action: 'DELETE',
    module: 'project',
    entityType: 'Milestone',
    entityId: milestone._id,
    before: { title: milestone.title },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return { deleted: true }
}

module.exports = {
  listMilestones,
  createMilestone,
  updateMilestone,
  deleteMilestone,
  recalculateProjectProgress,
}
