const Lead = require('./lead.model')
const Client = require('./client.model')
const Quotation = require('./quotation.model')
const auditLogService = require('../core/auditLog.service')
const docNumberGenerator = require('../../utils/docNumberGenerator')
const ApiError = require('../../utils/apiError')
const { hasPermission } = require('../../middlewares/rbac.middleware')
const { parseListQuery, buildMeta, escapeRegex } = require('../../utils/queryHelper')

const canReadAllLeads = actor => hasPermission(actor.permissions, 'crm:lead:read_all')

const buildOwnershipFilter = (actor, extra = {}) => {
  const filter = { isDeleted: false, ...extra }
  if (!canReadAllLeads(actor))
    filter.ownerId = actor.id

  return filter
}

const listLeads = async (query, actor) => {
  const { page, limit, skip, search, sort } = parseListQuery(query, [
    'createdAt',
    'title',
    'estimatedValue',
    'expectedCloseDate',
    'nextFollowUpDate',
  ])

  const filter = buildOwnershipFilter(actor)

  if (query.stage)
    filter.stage = query.stage
  if (query.source)
    filter.source = query.source
  if (query.clientId)
    filter.clientId = query.clientId
  if (query.ownerId && canReadAllLeads(actor))
    filter.ownerId = query.ownerId

  if (query.nextFollowUpDate) {
    const d = new Date(query.nextFollowUpDate)
    const start = new Date(d)
    start.setHours(0, 0, 0, 0)
    const end = new Date(d)
    end.setHours(23, 59, 59, 999)
    filter.nextFollowUpDate = { $gte: start, $lte: end }
  }

  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i')
    filter.$or = [{ title: regex }, { leadNumber: regex }]
  }

  const [items, total] = await Promise.all([
    Lead.find(filter)
      .populate('clientId', 'code companyName city')
      .populate('ownerId', 'name email')
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    Lead.countDocuments(filter),
  ])

  return {
    items,
    meta: buildMeta({ page, limit, total }),
  }
}

const getLeadById = async (id, actor) => {
  const lead = await Lead.findOne(buildOwnershipFilter(actor, { _id: id }))
    .populate('clientId', 'code companyName industry city phone email contacts')
    .populate('ownerId', 'name email')
    .populate('activities.createdBy', 'name email')
    .lean()

  if (!lead)
    throw new ApiError(404, 'Lead tidak ditemukan')

  const quotations = await Quotation.find({ leadId: lead._id, isDeleted: false })
    .sort({ createdAt: -1 })
    .select('quotationNumber baseQuotationNumber revisionNumber status grandTotal validUntil isLatestRevision createdAt')
    .lean()

  return {
    ...lead,
    quotations,
  }
}

const createLead = async (payload, actor, context = {}) => {
  const clientFilter = { _id: payload.clientId, isDeleted: false }
  if (!hasPermission(actor.permissions, 'crm:client:read_all'))
    clientFilter.ownerId = actor.id

  const client = await Client.findOne(clientFilter).lean()
  if (!client)
    throw new ApiError(404, 'Klien tidak ditemukan atau tidak dapat diakses')

  if (payload.stage === 'lost' && !String(payload.lostReason || '').trim())
    throw new ApiError(400, 'Alasan kalah (lostReason) wajib diisi jika stage adalah lost')

  const leadNumber = await docNumberGenerator.generate('LD', 'crm')
  const ownerId = canReadAllLeads(actor) && payload.ownerId ? payload.ownerId : actor.id

  const created = await Lead.create({
    ...payload,
    leadNumber,
    expectedCloseDate: payload.expectedCloseDate || null,
    nextFollowUpDate: payload.nextFollowUpDate || null,
    ownerId,
  })

  await auditLogService.record({
    userId: actor.id,
    action: 'CREATE',
    module: 'crm',
    entityType: 'Lead',
    entityId: created._id,
    after: { leadNumber: created.leadNumber, title: created.title, stage: created.stage },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return getLeadById(created._id, actor)
}

const updateLead = async (id, payload, actor, context = {}) => {
  const lead = await Lead.findOne(buildOwnershipFilter(actor, { _id: id }))
  if (!lead)
    throw new ApiError(404, 'Lead tidak ditemukan')

  const targetStage = payload.stage ?? lead.stage
  const targetLostReason = payload.lostReason ?? lead.lostReason
  if (targetStage === 'lost' && !String(targetLostReason || '').trim())
    throw new ApiError(400, 'Alasan kalah (lostReason) wajib diisi jika stage adalah lost')

  const before = { title: lead.title, stage: lead.stage, estimatedValue: lead.estimatedValue }

  const fields = [
    'title',
    'clientId',
    'stage',
    'source',
    'estimatedValue',
    'expectedCloseDate',
    'nextFollowUpDate',
    'lostReason',
  ]
  for (const field of fields) {
    if (payload[field] !== undefined)
      lead[field] = payload[field] === '' ? null : payload[field]
  }

  if (payload.ownerId && canReadAllLeads(actor))
    lead.ownerId = payload.ownerId

  await lead.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'UPDATE',
    module: 'crm',
    entityType: 'Lead',
    entityId: lead._id,
    before,
    after: { title: lead.title, stage: lead.stage, estimatedValue: lead.estimatedValue },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return getLeadById(lead._id, actor)
}

const updateLeadStage = async (id, { stage, lostReason }, actor, context = {}) => {
  const lead = await Lead.findOne(buildOwnershipFilter(actor, { _id: id }))
  if (!lead)
    throw new ApiError(404, 'Lead tidak ditemukan')

  if (stage === 'lost' && !String(lostReason || '').trim())
    throw new ApiError(400, 'Alasan kalah (lostReason) wajib diisi saat memindahkan lead ke stage lost')

  const beforeStage = lead.stage
  lead.stage = stage
  if (stage === 'lost')
    lead.lostReason = lostReason.trim()

  await lead.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'UPDATE',
    module: 'crm',
    entityType: 'Lead',
    entityId: lead._id,
    before: { stage: beforeStage },
    after: { stage: lead.stage, lostReason: lead.lostReason },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return getLeadById(lead._id, actor)
}

const addActivity = async (id, payload, actor, context = {}) => {
  const lead = await Lead.findOne(buildOwnershipFilter(actor, { _id: id }))
  if (!lead)
    throw new ApiError(404, 'Lead tidak ditemukan')

  lead.activities.push({
    type: payload.type,
    description: payload.description,
    activityDate: payload.activityDate ? new Date(payload.activityDate) : new Date(),
    attachments: payload.attachments || [],
    createdBy: actor.id,
  })

  await lead.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'UPDATE',
    module: 'crm',
    entityType: 'LeadActivity',
    entityId: lead._id,
    after: { type: payload.type, description: payload.description },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return getLeadById(lead._id, actor)
}

const convertToProject = async (id, actor, context = {}) => {
  const lead = await Lead.findOne(buildOwnershipFilter(actor, { _id: id }))
    .populate('clientId', 'code companyName siteAddress')
  if (!lead)
    throw new ApiError(404, 'Lead tidak ditemukan')

  if (lead.stage !== 'won')
    throw new ApiError(400, 'Hanya Lead berstatus "won" yang dapat dikonversi menjadi Project')

  if (lead.convertedProjectId)
    throw new ApiError(409, 'Lead ini sudah dikonversi menjadi Project sebelumnya')

  const acceptedQuotation = await Quotation.findOne({
    leadId: lead._id,
    isDeleted: false,
    status: { $in: ['accepted', 'approved'] },
  })
    .sort({ status: 1, revisionNumber: -1 })
    .lean()

  if (!acceptedQuotation)
    throw new ApiError(400, 'Lead harus memiliki Quotation berstatus "accepted" atau "approved" sebelum dikonversi ke Project')

  await auditLogService.record({
    userId: actor.id,
    action: 'APPROVE',
    module: 'crm',
    entityType: 'LeadConvert',
    entityId: lead._id,
    after: {
      leadNumber: lead.leadNumber,
      quotationId: acceptedQuotation._id,
      quotationNumber: acceptedQuotation.quotationNumber,
    },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return {
    readyForProject: true,
    leadId: lead._id,
    leadNumber: lead.leadNumber,
    title: lead.title,
    client: lead.clientId,
    quotation: {
      id: acceptedQuotation._id,
      quotationNumber: acceptedQuotation.quotationNumber,
      grandTotal: acceptedQuotation.grandTotal,
      clientPoNumber: acceptedQuotation.clientPoNumber,
      clientPoUrl: acceptedQuotation.clientPoUrl,
      items: acceptedQuotation.items,
    },
  }
}

const deleteLead = async (id, actor, context = {}) => {
  const lead = await Lead.findOne(buildOwnershipFilter(actor, { _id: id }))
  if (!lead)
    throw new ApiError(404, 'Lead tidak ditemukan')

  lead.isDeleted = true
  lead.deletedAt = new Date()
  await lead.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'DELETE',
    module: 'crm',
    entityType: 'Lead',
    entityId: lead._id,
    before: { leadNumber: lead.leadNumber, title: lead.title },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return { deleted: true }
}

module.exports = {
  listLeads,
  getLeadById,
  createLead,
  updateLead,
  updateLeadStage,
  addActivity,
  convertToProject,
  deleteLead,
}
