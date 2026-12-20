const crypto = require('crypto')
const Project = require('./project.model')
const ProjectBoq = require('./projectBoq.model')
const Milestone = require('./milestone.model')
const WorkReport = require('./workReport.model')
const BastDocument = require('./bastDocument.model')
const Quotation = require('../crm/quotation.model')
const Lead = require('../crm/lead.model')
const auditLogService = require('../core/auditLog.service')
const docNumberGenerator = require('../../utils/docNumberGenerator')
const { runInTransaction } = require('../../utils/transactionHelper')
const ApiError = require('../../utils/apiError')
const { hasPermission } = require('../../middlewares/rbac.middleware')
const { parseListQuery, buildMeta, escapeRegex } = require('../../utils/queryHelper')

const canReadAllProjects = actor => hasPermission(actor.permissions, 'project:project:read_all')
const canReadFinancial = actor => hasPermission(actor.permissions, 'project:project:read_financial')

const resolveProjectAccessFilter = async (actor, extra = {}) => {
  const filter = { isDeleted: false, ...extra }
  if (!canReadAllProjects(actor)) {
    const [ownedLeadIds, ownedQuotIds] = await Promise.all([
      Lead.find({ ownerId: actor.id, isDeleted: false }).distinct('_id'),
      Quotation.find({ ownerId: actor.id, isDeleted: false }).distinct('_id'),
    ])
    filter.$or = [
      { pmId: actor.id },
      { teamMemberIds: actor.id },
      ...(ownedLeadIds.length ? [{ leadId: { $in: ownedLeadIds } }] : []),
      ...(ownedQuotIds.length ? [{ quotationId: { $in: ownedQuotIds } }] : []),
    ]
  }
  return filter
}

const sanitizeProject = (doc, includeFinancial) => {
  if (!doc)
    return null
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc }
  if (!includeFinancial) {
    delete obj.contractValue
    delete obj.costBudget
  }
  return obj
}

const assertProjectAccessible = async (projectId, actor) => {
  const filter = await resolveProjectAccessFilter(actor, { _id: projectId })
  const project = await Project.findOne(filter)
  if (!project)
    throw new ApiError(404, 'Proyek tidak ditemukan atau Anda tidak memiliki akses')
  return project
}

const listProjects = async (query, actor) => {
  const { page, limit, skip, search, sort } = parseListQuery(query, [
    'createdAt',
    'projectNumber',
    'name',
    'targetEndDate',
    'progressPercent',
  ])

  const filter = await resolveProjectAccessFilter(actor)

  if (query.status)
    filter.status = query.status
  if (query.projectType)
    filter.projectType = query.projectType
  if (query.clientId)
    filter.clientId = query.clientId
  if (query.pmId && canReadAllProjects(actor))
    filter.pmId = query.pmId

  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i')
    const searchCond = [{ projectNumber: regex }, { name: regex }, { clientPoNumber: regex }]
    if (filter.$or) {
      filter.$and = [{ $or: filter.$or }, { $or: searchCond }]
      delete filter.$or
    } else {
      filter.$or = searchCond
    }
  }

  const [rawItems, total] = await Promise.all([
    Project.find(filter)
      .populate('clientId', 'code companyName city')
      .populate('pmId', 'name email')
      .populate('teamMemberIds', 'name email')
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    Project.countDocuments(filter),
  ])

  const includeFinancial = canReadFinancial(actor)
  const items = rawItems.map(item => sanitizeProject(item, includeFinancial))

  return {
    items,
    meta: buildMeta({ page, limit, total }),
  }
}

const getProjectById = async (id, actor) => {
  const filter = await resolveProjectAccessFilter(actor, { _id: id })
  const project = await Project.findOne(filter)
    .populate('clientId', 'code companyName city siteAddress phone email')
    .populate('pmId', 'name email phone')
    .populate('teamMemberIds', 'name email phone')
    .populate('quotationId', 'quotationNumber grandTotal status')
    .populate('leadId', 'leadNumber title')
    .populate('costBudget.submittedBy', 'name email')
    .populate('costBudget.reviewedBy', 'name email')
    .lean()

  if (!project)
    throw new ApiError(404, 'Proyek tidak ditemukan atau Anda tidak memiliki akses')

  return sanitizeProject(project, canReadFinancial(actor))
}

const createProject = async (payload, actor, context = {}) => {
  const createdId = await runInTransaction(async session => {
    const opts = session ? { session } : {}
    let quotation = null

    if (payload.quotationId) {
      quotation = await Quotation.findOne({ _id: payload.quotationId, isDeleted: false }, null, opts)
      if (!quotation)
        throw new ApiError(404, 'Quotation referensi tidak ditemukan')
    }

    const clientId = payload.clientId || quotation?.clientId
    if (!clientId)
      throw new ApiError(400, 'Klien (clientId) wajib diisi')

    const projectNumber = await docNumberGenerator.generate('PRJ', 'project', { session })

    const [created] = await Project.create(
      [
        {
          projectNumber,
          name: payload.name,
          projectType: payload.projectType || 'installation',
          clientId,
          leadId: payload.leadId || quotation?.leadId || null,
          quotationId: quotation ? quotation._id : null,
          clientPoNumber: payload.clientPoNumber || quotation?.clientPoNumber || '',
          clientPoUrl: payload.clientPoUrl || quotation?.clientPoUrl || null,
          siteAddress: payload.siteAddress || '',
          contractValue: payload.contractValue !== undefined
            ? payload.contractValue
            : (quotation?.grandTotal || 0),
          status: payload.status || 'planning',
          startDate: payload.startDate || null,
          targetEndDate: payload.targetEndDate || null,
          pmId: payload.pmId || actor.id,
          teamMemberIds: Array.from(new Set(payload.teamMemberIds || [])),
          notes: payload.notes || '',
        },
      ],
      opts,
    )

    // Tautkan Lead CRM ke proyek ini
    const linkedLeadId = payload.leadId || quotation?.leadId
    if (linkedLeadId) {
      await Lead.updateOne(
        { _id: linkedLeadId, isDeleted: false },
        { $set: { convertedProjectId: created._id } },
        opts,
      )
    }

    // Salin item Quotation ke BoQ awal jika diminta
    if (quotation && payload.copyBoqFromQuotation !== false && quotation.items?.length) {
      const boqDocs = quotation.items.map(item => ({
        projectId: created._id,
        itemType: item.itemType === 'service' ? 'service' : 'product',
        itemId: item.itemId || null,
        itemName: item.name,
        specification: item.description || '',
        unit: item.unit || 'unit',
        plannedQty: Math.max(1, Number(item.qty) || 1),
        issuedQty: 0,
        createdBy: actor.id,
      }))
      await ProjectBoq.insertMany(boqDocs, opts)
    }

    return created._id
  })

  await auditLogService.record({
    userId: actor.id,
    action: 'CREATE',
    module: 'project',
    entityType: 'Project',
    entityId: createdId,
    after: { name: payload.name, projectType: payload.projectType },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return getProjectById(createdId, actor)
}

const updateProject = async (id, payload, actor, context = {}) => {
  const project = await assertProjectAccessible(id, actor)

  const nextStatus = payload.status ?? project.status
  const nextType = payload.projectType ?? project.projectType

  // Syarat Penyelesaian Proyek: wajib minimal 1 BAST signed (kecuali internal)
  if (nextStatus === 'completed' && nextType !== 'internal') {
    const signedBastCount = await BastDocument.countDocuments({
      projectId: project._id,
      status: 'signed',
      isDeleted: false,
    })
    if (signedBastCount === 0)
      throw new ApiError(400, 'Proyek non-internal tidak dapat diselesaikan sebelum minimal ada 1 dokumen BAST berstatus signed')
  }

  const before = { name: project.name, status: project.status, pmId: project.pmId }

  const fields = [
    'name',
    'projectType',
    'clientId',
    'clientPoNumber',
    'clientPoUrl',
    'siteAddress',
    'status',
    'startDate',
    'targetEndDate',
    'pmId',
    'notes',
  ]
  for (const field of fields) {
    if (payload[field] !== undefined)
      project[field] = payload[field] === '' ? null : payload[field]
  }

  if (payload.contractValue !== undefined && canReadFinancial(actor))
    project.contractValue = payload.contractValue

  if (payload.costBudget !== undefined && canReadFinancial(actor)) {
    project.costBudget = {
      material: Number(payload.costBudget.material || 0),
      subcon: Number(payload.costBudget.subcon || 0),
      cashAdvance: Number(payload.costBudget.cashAdvance || 0),
      expense: Number(payload.costBudget.expense || 0),
      notes: payload.costBudget.notes || '',
      status: 'draft',
      submittedBy: null,
      submittedAt: null,
      reviewedBy: null,
      reviewedAt: null,
      reviewNote: '',
    }
  }

  if (payload.teamMemberIds !== undefined)
    project.teamMemberIds = Array.from(new Set(payload.teamMemberIds))

  if (nextStatus === 'completed' && !project.actualEndDate)
    project.actualEndDate = new Date()

  await project.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'UPDATE',
    module: 'project',
    entityType: 'Project',
    entityId: project._id,
    before,
    after: { name: project.name, status: project.status, pmId: project.pmId },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return getProjectById(project._id, actor)
}

const updatePublicShare = async (id, { isEnabled, regenerateToken, expiresAt }, actor, context = {}) => {
  const project = await assertProjectAccessible(id, actor)

  if (!project.publicShare)
    project.publicShare = { isEnabled: false, shareToken: undefined, expiresAt: null }

  if (isEnabled !== undefined)
    project.publicShare.isEnabled = Boolean(isEnabled)

  if (expiresAt !== undefined)
    project.publicShare.expiresAt = expiresAt ? new Date(expiresAt) : null

  if (regenerateToken || (project.publicShare.isEnabled && !project.publicShare.shareToken))
    project.publicShare.shareToken = crypto.randomBytes(24).toString('hex')

  await project.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'UPDATE',
    module: 'project',
    entityType: 'ProjectPublicShare',
    entityId: project._id,
    after: { isEnabled: project.publicShare.isEnabled, expiresAt: project.publicShare.expiresAt },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return {
    isEnabled: project.publicShare.isEnabled,
    shareToken: project.publicShare.shareToken,
    expiresAt: project.publicShare.expiresAt,
  }
}

const deleteProject = async (id, actor, context = {}) => {
  const project = await assertProjectAccessible(id, actor)

  project.isDeleted = true
  project.deletedAt = new Date()
  if (project.publicShare)
    project.publicShare.isEnabled = false
  await project.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'DELETE',
    module: 'project',
    entityType: 'Project',
    entityId: project._id,
    before: { projectNumber: project.projectNumber, name: project.name },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return { deleted: true }
}

/**
 * Public Client Progress Micro-site (Allowlist ketat: ZERO data finansial / internal)
 */
const getPublicProjectByToken = async shareToken => {
  const project = await Project.findOne({
    'publicShare.shareToken': shareToken,
    'publicShare.isEnabled': true,
    isDeleted: false,
  })
    .populate('clientId', 'companyName')
    .populate('pmId', 'name')
    .lean()

  if (!project)
    throw new ApiError(404, 'Tautan progres proyek tidak ditemukan atau sudah dinonaktifkan')

  if (project.publicShare?.expiresAt && new Date(project.publicShare.expiresAt) < new Date())
    throw new ApiError(404, 'Tautan progres proyek sudah kedaluwarsa')

  const [milestones, workReports, bastDocuments] = await Promise.all([
    Milestone.find({ projectId: project._id, isDeleted: false })
      .sort({ sortOrder: 1, createdAt: 1 })
      .select('title dueDate weightPercent status completedAt')
      .lean(),
    WorkReport.find({ projectId: project._id, status: 'reviewed', isDeleted: false })
      .sort({ reportDate: -1 })
      .select('reportNumber reportDate workType workSummary attachments')
      .lean(),
    BastDocument.find({ projectId: project._id, status: 'signed', isDeleted: false })
      .sort({ handoverDate: -1 })
      .select('bastNumber handoverDate signedFileUrl')
      .lean(),
  ])

  return {
    projectNumber: project.projectNumber,
    name: project.name,
    clientName: project.clientId?.companyName || '-',
    siteAddress: project.siteAddress || '',
    status: project.status,
    progressPercent: project.progressPercent || 0,
    startDate: project.startDate,
    targetEndDate: project.targetEndDate,
    warrantyEndDate: project.warrantyEndDate,
    pmName: project.pmId?.name || '-',
    milestones: milestones.map(m => ({
      title: m.title,
      dueDate: m.dueDate,
      weightPercent: m.weightPercent,
      status: m.status,
      completedAt: m.completedAt,
    })),
    workReports: workReports.map(w => ({
      reportNumber: w.reportNumber,
      reportDate: w.reportDate,
      workType: w.workType,
      workSummary: w.workSummary,
      attachments: w.attachments || [],
    })),
    bastDocuments: bastDocuments.map(b => ({
      bastNumber: b.bastNumber,
      handoverDate: b.handoverDate,
      signedFileUrl: b.signedFileUrl,
    })),
  }
}

const submitProjectRab = async (id, actor, context = {}) => {
  const project = await assertProjectAccessible(id, actor)
  const cb = project.costBudget || {}
  const totalBudget = Number(cb.material || 0)
    + Number(cb.subcon || 0)
    + Number(cb.cashAdvance || 0)
    + Number(cb.expense || 0)

  if (totalBudget <= 0)
    throw new ApiError(400, 'Isi minimal satu pos anggaran RAB sebelum mengajukan approval Director')

  if (!['draft', 'rejected'].includes(cb.status || 'draft'))
    throw new ApiError(400, `RAB dengan status "${cb.status}" tidak dapat diajukan ulang`)

  project.costBudget.status = 'pending_approval'
  project.costBudget.submittedBy = actor.id
  project.costBudget.submittedAt = new Date()
  project.costBudget.reviewNote = ''
  await project.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'UPDATE',
    module: 'project',
    entityType: 'ProjectRab',
    entityId: project._id,
    after: { status: 'pending_approval', totalBudget },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return getProjectById(project._id, actor)
}

const approveProjectRab = async (id, { note = '' }, actor, context = {}) => {
  const project = await Project.findOne({ _id: id, isDeleted: false })
  if (!project)
    throw new ApiError(404, 'Proyek tidak ditemukan')

  if (project.costBudget?.status !== 'pending_approval')
    throw new ApiError(400, 'Hanya RAB berstatus pending_approval yang dapat disetujui Director')

  project.costBudget.status = 'approved'
  project.costBudget.reviewedBy = actor.id
  project.costBudget.reviewedAt = new Date()
  project.costBudget.reviewNote = note || ''
  await project.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'APPROVE',
    module: 'project',
    entityType: 'ProjectRab',
    entityId: project._id,
    after: { status: 'approved', note },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return getProjectById(project._id, actor)
}

const rejectProjectRab = async (id, { note }, actor, context = {}) => {
  const project = await Project.findOne({ _id: id, isDeleted: false })
  if (!project)
    throw new ApiError(404, 'Proyek tidak ditemukan')

  if (project.costBudget?.status !== 'pending_approval')
    throw new ApiError(400, 'Hanya RAB berstatus pending_approval yang dapat ditolak')

  project.costBudget.status = 'rejected'
  project.costBudget.reviewedBy = actor.id
  project.costBudget.reviewedAt = new Date()
  project.costBudget.reviewNote = note
  await project.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'APPROVE',
    module: 'project',
    entityType: 'ProjectRab',
    entityId: project._id,
    after: { status: 'rejected', note },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return getProjectById(project._id, actor)
}

const listPendingProjectLeads = async () => {
  const leads = await Lead.find({
    isDeleted: false,
    stage: 'won',
    convertedProjectId: null,
  })
    .populate('clientId', 'code companyName siteAddress')
    .populate('ownerId', 'name')
    .sort({ updatedAt: -1 })
    .limit(50)
    .lean()

  if (!leads.length) return []

  const leadIds = leads.map(l => l._id)
  const quotations = await Quotation.find({
    leadId: { $in: leadIds },
    isDeleted: false,
    status: { $in: ['accepted', 'approved'] },
  })
    .sort({ status: 1, revisionNumber: -1 })
    .select('leadId quotationNumber grandTotal clientPoNumber clientPoUrl status')
    .lean()

  const quotByLead = new Map()
  for (const q of quotations) {
    const key = String(q.leadId)
    if (!quotByLead.has(key))
      quotByLead.set(key, q)
  }

  return leads
    .filter(l => quotByLead.has(String(l._id)))
    .map(l => ({
      ...l,
      quotation: quotByLead.get(String(l._id)),
    }))
}

module.exports = {
  listProjects,
  listPendingProjectLeads,
  getProjectById,
  createProject,
  updateProject,
  updatePublicShare,
  deleteProject,
  getPublicProjectByToken,
  assertProjectAccessible,
  canReadFinancial,
  submitProjectRab,
  approveProjectRab,
  rejectProjectRab,
}
