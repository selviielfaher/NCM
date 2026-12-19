const WorkReport = require('./workReport.model')
const { assertProjectAccessible } = require('./project.service')
const auditLogService = require('../core/auditLog.service')
const docNumberGenerator = require('../../utils/docNumberGenerator')
const ApiError = require('../../utils/apiError')
const { hasPermission } = require('../../middlewares/rbac.middleware')

const canReadAllWorkReports = actor => hasPermission(actor.permissions, 'project:work_report:read_all')

const buildWorkReportFilter = (projectId, actor, extra = {}) => {
  const filter = { projectId, isDeleted: false, ...extra }
  if (!canReadAllWorkReports(actor))
    filter.technicianId = actor.id
  return filter
}

const listWorkReports = async (projectId, actor) => {
  await assertProjectAccessible(projectId, actor)

  return WorkReport.find(buildWorkReportFilter(projectId, actor))
    .populate('technicianId', 'name email')
    .populate('taskId', 'title')
    .populate('reviewedBy', 'name email')
    .sort({ reportDate: -1, createdAt: -1 })
    .lean()
}

const createWorkReport = async (projectId, payload, actor, context = {}) => {
  const project = await assertProjectAccessible(projectId, actor)

  // Jika bukan admin/PM (:read_all), pastikan user terdaftar di teamMemberIds atau pmId proyek
  if (!canReadAllWorkReports(actor)) {
    const isAssigned = project.pmId.toString() === actor.id
      || (project.teamMemberIds || []).some(uid => uid.toString() === actor.id)
    if (!isAssigned)
      throw new ApiError(403, 'Anda tidak ditugaskan pada proyek ini')
  }

  const reportNumber = await docNumberGenerator.generate('WR', 'project')

  const created = await WorkReport.create({
    reportNumber,
    projectId,
    taskId: payload.taskId || null,
    technicianId: actor.id,
    workType: payload.workType || 'onsite',
    reportDate: payload.reportDate ? new Date(payload.reportDate) : new Date(),
    startTime: payload.startTime || '',
    endTime: payload.endTime || '',
    workSummary: payload.workSummary,
    issuesFound: payload.issuesFound || '',
    nextAction: payload.nextAction || '',
    progressNotes: payload.progressNotes || '',
    attachments: payload.attachments || [],
    status: 'submitted',
  })

  await auditLogService.record({
    userId: actor.id,
    action: 'CREATE',
    module: 'project',
    entityType: 'WorkReport',
    entityId: created._id,
    after: { reportNumber: created.reportNumber, workType: created.workType },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return WorkReport.findById(created._id)
    .populate('technicianId', 'name email')
    .populate('taskId', 'title')
    .lean()
}

const updateWorkReport = async (projectId, id, payload, actor, context = {}) => {
  await assertProjectAccessible(projectId, actor)

  const report = await WorkReport.findOne(buildWorkReportFilter(projectId, actor, { _id: id }))
  if (!report)
    throw new ApiError(404, 'Work report tidak ditemukan')

  if (report.status === 'reviewed')
    throw new ApiError(400, 'Work report yang sudah berstatus reviewed terkunci dan tidak dapat diedit')

  const fields = ['taskId', 'workType', 'reportDate', 'startTime', 'endTime', 'workSummary', 'issuesFound', 'nextAction', 'progressNotes', 'attachments']
  for (const field of fields) {
    if (payload[field] !== undefined)
      report[field] = payload[field] === '' ? null : payload[field]
  }

  await report.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'UPDATE',
    module: 'project',
    entityType: 'WorkReport',
    entityId: report._id,
    after: { reportNumber: report.reportNumber },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return WorkReport.findById(report._id)
    .populate('technicianId', 'name email')
    .populate('taskId', 'title')
    .lean()
}

const reviewWorkReport = async (projectId, id, { pmNotes = '' }, actor, context = {}) => {
  await assertProjectAccessible(projectId, actor)

  const report = await WorkReport.findOne({ _id: id, projectId, isDeleted: false })
  if (!report)
    throw new ApiError(404, 'Work report tidak ditemukan')

  report.status = 'reviewed'
  report.reviewedBy = actor.id
  report.reviewedAt = new Date()
  report.pmNotes = pmNotes || ''
  await report.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'APPROVE',
    module: 'project',
    entityType: 'WorkReport',
    entityId: report._id,
    after: { status: 'reviewed', pmNotes: report.pmNotes },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return WorkReport.findById(report._id)
    .populate('technicianId', 'name email')
    .populate('reviewedBy', 'name email')
    .lean()
}

const deleteWorkReport = async (projectId, id, actor, context = {}) => {
  await assertProjectAccessible(projectId, actor)

  const report = await WorkReport.findOne(buildWorkReportFilter(projectId, actor, { _id: id }))
  if (!report)
    throw new ApiError(404, 'Work report tidak ditemukan')

  if (report.status === 'reviewed')
    throw new ApiError(400, 'Work report yang sudah berstatus reviewed tidak dapat dihapus')

  report.isDeleted = true
  report.deletedAt = new Date()
  await report.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'DELETE',
    module: 'project',
    entityType: 'WorkReport',
    entityId: report._id,
    before: { reportNumber: report.reportNumber },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return { deleted: true }
}

module.exports = {
  listWorkReports,
  createWorkReport,
  updateWorkReport,
  reviewWorkReport,
  deleteWorkReport,
}
