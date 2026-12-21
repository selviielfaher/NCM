const BastDocument = require('./bastDocument.model')
const Project = require('./project.model')
const StockMovement = require('../inventory/stockMovement.model')
const Quotation = require('../crm/quotation.model')
const Lead = require('../crm/lead.model')
const WorkReport = require('./workReport.model')
const { assertProjectAccessible } = require('./project.service')
const auditLogService = require('../core/auditLog.service')
const docNumberGenerator = require('../../utils/docNumberGenerator')
const { runInTransaction } = require('../../utils/transactionHelper')
const ApiError = require('../../utils/apiError')

const listBast = async (projectId, actor) => {
  await assertProjectAccessible(projectId, actor)

  return BastDocument.find({ projectId, isDeleted: false })
    .populate('createdBy', 'name email')
    .sort({ createdAt: -1 })
    .lean()
}

const createBast = async (projectId, payload, actor, context = {}) => {
  await assertProjectAccessible(projectId, actor)

  const bastNumber = await docNumberGenerator.generate('BAST', 'project')

  const created = await BastDocument.create({
    bastNumber,
    projectId,
    isFinal: payload.isFinal !== undefined ? payload.isFinal : true,
    handoverDate: payload.handoverDate ? new Date(payload.handoverDate) : new Date(),
    clientRepresentativeName: payload.clientRepresentativeName,
    clientRepresentativeRole: payload.clientRepresentativeRole || '',
    summary: payload.summary || '',
    punchListNotes: payload.punchListNotes || '',
    warrantyMonths: payload.warrantyMonths ?? 12,
    supportingDocs: payload.supportingDocs || [],
    status: 'draft',
    createdBy: actor.id,
  })

  await auditLogService.record({
    userId: actor.id,
    action: 'CREATE',
    module: 'project',
    entityType: 'BastDocument',
    entityId: created._id,
    after: { bastNumber: created.bastNumber, isFinal: created.isFinal },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return created.toObject()
}

const updateBast = async (projectId, id, payload, actor, context = {}) => {
  await assertProjectAccessible(projectId, actor)

  const bast = await BastDocument.findOne({ _id: id, projectId, isDeleted: false })
  if (!bast)
    throw new ApiError(404, 'Dokumen BAST tidak ditemukan')

  if (bast.status !== 'draft')
    throw new ApiError(400, 'Dokumen BAST hanya dapat diedit selama masih berstatus draft')

  const fields = [
    'isFinal',
    'handoverDate',
    'clientRepresentativeName',
    'clientRepresentativeRole',
    'summary',
    'punchListNotes',
    'warrantyMonths',
    'supportingDocs',
  ]
  for (const field of fields) {
    if (payload[field] !== undefined)
      bast[field] = payload[field]
  }

  await bast.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'UPDATE',
    module: 'project',
    entityType: 'BastDocument',
    entityId: bast._id,
    after: { bastNumber: bast.bastNumber },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return bast.toObject()
}

const signBast = async (projectId, id, { signedFileUrl }, actor, context = {}) => {
  await assertProjectAccessible(projectId, actor)

  const updated = await runInTransaction(async session => {
    const opts = session ? { session } : {}
    const bast = await BastDocument.findOne({ _id: id, projectId, isDeleted: false }, null, opts)
    if (!bast)
      throw new ApiError(404, 'Dokumen BAST tidak ditemukan')

    bast.status = 'signed'
    bast.signedFileUrl = signedFileUrl
    bast.signedAt = new Date()
    await bast.save(opts)

    if (bast.isFinal) {
      const handover = new Date(bast.handoverDate || new Date())
      const warrantyEnd = new Date(handover)
      warrantyEnd.setMonth(warrantyEnd.getMonth() + (Number(bast.warrantyMonths) || 0))

      await Project.updateOne(
        { _id: projectId, isDeleted: false },
        { $set: { warrantyEndDate: warrantyEnd } },
        opts,
      )
    }

    return bast.toObject()
  })

  await auditLogService.record({
    userId: actor.id,
    action: 'APPROVE',
    module: 'project',
    entityType: 'BastDocument',
    entityId: updated._id,
    after: { bastNumber: updated.bastNumber, status: 'signed', signedFileUrl },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return updated
}

const getBastForPdf = async (projectId, id, actor) => {
  await assertProjectAccessible(projectId, actor)

  const bast = await BastDocument.findOne({ _id: id, projectId, isDeleted: false })
    .populate({
      path: 'projectId',
      populate: [
        { path: 'clientId', select: 'companyName billingAddress siteAddress city' },
        { path: 'pmId', select: 'name email' },
      ],
    })
    .lean()

  if (!bast)
    throw new ApiError(404, 'Dokumen BAST tidak ditemukan')

  return bast
}

const getBastSupportingPool = async (projectId, actor) => {
  const project = await assertProjectAccessible(projectId, actor)
  const [deliveryOrders, workReports] = await Promise.all([
    StockMovement.find({
      projectId,
      movementType: 'out_project',
    })
      .select('movementNumber movementDate signedDeliveryOrderUrl receivedBy deliveredAt items')
      .sort({ movementDate: -1 })
      .lean(),
    WorkReport.find({
      projectId,
      isDeleted: false,
      'attachments.0': { $exists: true },
    })
      .select('reportNumber reportDate workSummary attachments')
      .sort({ reportDate: -1 })
      .limit(50)
      .lean(),
  ])

  let clientPoNumber = project.clientPoNumber || ''
  let clientPoUrl = project.clientPoUrl || null

  if (!clientPoUrl && (project.quotationId || project.leadId)) {
    const quotFilter = project.quotationId
      ? { _id: project.quotationId, isDeleted: false }
      : { leadId: project.leadId, isDeleted: false, clientPoUrl: { $ne: null } }
    const quot = await Quotation.findOne(quotFilter)
      .sort({ revisionNumber: -1 })
      .select('clientPoNumber clientPoUrl')
      .lean()
    if (quot) {
      if (!clientPoNumber && quot.clientPoNumber) clientPoNumber = quot.clientPoNumber
      if (quot.clientPoUrl) clientPoUrl = quot.clientPoUrl
    }
  }

  if (!clientPoUrl && project.leadId) {
    const lead = await Lead.findById(project.leadId).select('activities').lean()
    const attachments = (lead?.activities || []).flatMap(a => a.attachments || []).filter(Boolean)
    if (attachments.length)
      clientPoUrl = attachments[attachments.length - 1]
  }

  const workReportPhotos = []
  for (const wr of workReports) {
    for (const fileUrl of (wr.attachments || [])) {
      if (!fileUrl) continue
      if (!/\.(png|jpe?g|webp)$/i.test(fileUrl)) continue
      workReportPhotos.push({
        reportNumber: wr.reportNumber,
        reportDate: wr.reportDate,
        workSummary: wr.workSummary || '',
        fileUrl,
      })
    }
  }

  return {
    clientPoNumber,
    clientPoUrl,
    deliveryOrders: deliveryOrders.map(d => ({
      _id: d._id,
      movementNumber: d.movementNumber,
      movementDate: d.movementDate,
      signedDeliveryOrderUrl: d.signedDeliveryOrderUrl || null,
      receivedBy: d.receivedBy || '',
      deliveredAt: d.deliveredAt || null,
      itemCount: d.items?.length || 0,
    })),
    workReportPhotos,
  }
}

const deleteBast = async (projectId, id, actor, context = {}) => {
  await assertProjectAccessible(projectId, actor)

  const bast = await BastDocument.findOne({ _id: id, projectId, isDeleted: false })
  if (!bast)
    throw new ApiError(404, 'Dokumen BAST tidak ditemukan')

  if (bast.status !== 'draft')
    throw new ApiError(400, 'BAST yang sudah ditandatangani (signed) tidak dapat dihapus')

  bast.isDeleted = true
  bast.deletedAt = new Date()
  await bast.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'DELETE',
    module: 'project',
    entityType: 'BastDocument',
    entityId: bast._id,
    before: { bastNumber: bast.bastNumber, status: bast.status },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return { deleted: true, bastNumber: bast.bastNumber }
}

module.exports = {
  listBast,
  getBastSupportingPool,
  createBast,
  updateBast,
  deleteBast,
  signBast,
  getBastForPdf,
}
