const Employee = require('./employee.model')
const LeaveRequest = require('./leaveRequest.model')
const EmployeeReport = require('./employeeReport.model')
const KpiMetric = require('./kpiMetric.model')
const { resolveEmployeeForActor } = require('./employeeAttendance.service')
const { buildDivisionAutoSummary, getReportCompliance } = require('./reportAnalytics.service')
const auditLogService = require('../core/auditLog.service')
const docNumberGenerator = require('../../utils/docNumberGenerator')
const { runInTransaction } = require('../../utils/transactionHelper')
const ApiError = require('../../utils/apiError')
const { hasPermission } = require('../../middlewares/rbac.middleware')
const { parseListQuery, buildMeta } = require('../../utils/queryHelper')

// =========================================================================
// 1. LEAVE REQUESTS (Anti-Overlap, Cancel Pending, Atomic LeaveBalance)
// =========================================================================
const calcDaysInclusive = (startDate, endDate) => {
  const s = new Date(startDate)
  const e = new Date(endDate)
  s.setUTCHours(0, 0, 0, 0)
  e.setUTCHours(0, 0, 0, 0)
  if (e < s)
    throw new ApiError(400, 'Tanggal selesai tidak boleh sebelum tanggal mulai')
  return Math.floor((e - s) / 86400000) + 1
}

const listLeaves = async (query, actor) => {
  const { page, limit, skip, sort } = parseListQuery(query, ['createdAt', 'startDate'])
  const filter = { isDeleted: false }
  const canApprove = hasPermission(actor.permissions, 'hris:leave:approve')

  if (!canApprove)
    filter.userId = actor.id
  else if (query.employeeId)
    filter.employeeId = query.employeeId

  if (query.status)
    filter.status = query.status
  if (query.leaveType)
    filter.leaveType = query.leaveType

  const [items, total] = await Promise.all([
    LeaveRequest.find(filter)
      .populate('employeeId', 'employeeNumber fullName department position leaveBalance')
      .populate('reviewedBy', 'name')
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    LeaveRequest.countDocuments(filter),
  ])

  return { items, meta: buildMeta({ page, limit, total }) }
}

const createLeave = async (payload, actor, context = {}) => {
  const emp = await resolveEmployeeForActor(actor)
  const totalDays = calcDaysInclusive(payload.startDate, payload.endDate)

  if (payload.leaveType === 'annual' && (emp.leaveBalance || 0) < totalDays)
    throw new ApiError(400, `Saldo cuti tahunan tidak mencukupi (tersisa ${emp.leaveBalance || 0} hari, diajukan ${totalDays} hari)`)

  const start = new Date(payload.startDate)
  const end = new Date(payload.endDate)

  const overlapping = await LeaveRequest.findOne({
    userId: actor.id,
    isDeleted: false,
    status: { $in: ['pending', 'approved'] },
    startDate: { $lte: end },
    endDate: { $gte: start },
  }).lean()

  if (overlapping)
    throw new ApiError(409, `Tanggal cuti beririsan dengan pengajuan ${overlapping.leaveNumber} (${overlapping.status})`)

  const leaveNumber = await docNumberGenerator.generate('LV', 'hris')
  const created = await LeaveRequest.create({
    leaveNumber,
    employeeId: emp._id,
    userId: actor.id,
    leaveType: payload.leaveType,
    startDate: start,
    endDate: end,
    totalDays,
    reason: payload.reason,
    attachmentUrl: payload.attachmentUrl || null,
    status: 'pending',
  })

  await auditLogService.record({
    userId: actor.id,
    action: 'CREATE',
    module: 'hris',
    entityType: 'LeaveRequest',
    entityId: created._id,
    after: { leaveNumber, leaveType: payload.leaveType, totalDays },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return LeaveRequest.findById(created._id)
    .populate('employeeId', 'employeeNumber fullName department leaveBalance')
    .lean()
}

const cancelLeave = async (id, actor, context = {}) => {
  const leave = await LeaveRequest.findOne({ _id: id, isDeleted: false })
  if (!leave)
    throw new ApiError(404, 'Pengajuan cuti tidak ditemukan')
  if (String(leave.userId) !== String(actor.id))
    throw new ApiError(403, 'Anda hanya dapat membatalkan pengajuan cuti milik sendiri')
  if (leave.status !== 'pending')
    throw new ApiError(400, 'Hanya pengajuan berstatus pending yang dapat dibatalkan')

  leave.status = 'cancelled'
  await leave.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'UPDATE',
    module: 'hris',
    entityType: 'LeaveRequest',
    entityId: leave._id,
    after: { status: 'cancelled' },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return leave.toObject()
}

const approveLeave = async (id, { reviewNote = '' }, actor, context = {}) => {
  const updatedId = await runInTransaction(async session => {
    const opts = session ? { session } : {}
    const leave = await LeaveRequest.findOne({ _id: id, isDeleted: false }, null, opts)
    if (!leave)
      throw new ApiError(404, 'Pengajuan cuti tidak ditemukan')
    if (leave.status !== 'pending')
      throw new ApiError(400, 'Hanya pengajuan berstatus pending yang dapat disetujui')

    if (leave.leaveType === 'annual') {
      const emp = await Employee.findOne({ _id: leave.employeeId, isDeleted: false }, null, opts)
      if (!emp)
        throw new ApiError(404, 'Data karyawan tidak ditemukan')
      if ((emp.leaveBalance || 0) < leave.totalDays)
        throw new ApiError(400, `Saldo cuti karyawan tidak mencukupi (tersisa ${emp.leaveBalance || 0} hari)`)

      emp.leaveBalance -= leave.totalDays
      await emp.save(opts)
    }

    leave.status = 'approved'
    leave.reviewedBy = actor.id
    leave.reviewedAt = new Date()
    leave.reviewNote = reviewNote
    await leave.save(opts)

    return leave._id
  })

  await auditLogService.record({
    userId: actor.id,
    action: 'APPROVE',
    module: 'hris',
    entityType: 'LeaveRequest',
    entityId: updatedId,
    after: { status: 'approved', reviewNote },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return LeaveRequest.findById(updatedId)
    .populate('employeeId', 'employeeNumber fullName department leaveBalance')
    .populate('reviewedBy', 'name')
    .lean()
}

const rejectLeave = async (id, { reviewNote = '' }, actor, context = {}) => {
  const leave = await LeaveRequest.findOne({ _id: id, isDeleted: false })
  if (!leave)
    throw new ApiError(404, 'Pengajuan cuti tidak ditemukan')
  if (leave.status !== 'pending')
    throw new ApiError(400, 'Hanya pengajuan berstatus pending yang dapat ditolak')

  leave.status = 'rejected'
  leave.reviewedBy = actor.id
  leave.reviewedAt = new Date()
  leave.reviewNote = reviewNote
  await leave.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'REJECT',
    module: 'hris',
    entityType: 'LeaveRequest',
    entityId: leave._id,
    after: { status: 'rejected', reviewNote },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return leave.toObject()
}

// =========================================================================
// 2. EMPLOYEE WORK REPORTS (Daily / Weekly / Monthly + Review & Rating)
// =========================================================================
const buildReportFilter = (query, actor) => {
  const filter = { isDeleted: false }
  const canReadAll = hasPermission(actor.permissions, 'hris:report:read_all')

  if (!canReadAll)
    filter.userId = actor.id
  else if (query.employeeId)
    filter.employeeId = query.employeeId

  if (query.department)
    filter.department = query.department
  if (query.reportType)
    filter.reportType = query.reportType
  if (query.status)
    filter.status = query.status
  if (query.periodStart || query.periodEnd) {
    if (query.periodEnd) {
      const end = new Date(query.periodEnd)
      end.setUTCHours(23, 59, 59, 999)
      filter.periodStart = { $lte: end }
    }
    if (query.periodStart) {
      const start = new Date(query.periodStart)
      start.setUTCHours(0, 0, 0, 0)
      filter.periodEnd = { $gte: start }
    }
  }
  return filter
}

const listReports = async (query, actor) => {
  const { page, limit, skip, sort } = parseListQuery(query, ['createdAt', 'periodStart'])
  const filter = buildReportFilter(query, actor)

  const [items, total] = await Promise.all([
    EmployeeReport.find(filter)
      .populate('employeeId', 'employeeNumber fullName department position')
      .populate('reviewedBy', 'name')
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    EmployeeReport.countDocuments(filter),
  ])

  return { items, meta: buildMeta({ page, limit, total }) }
}

const getReportAutoSummaryForActor = async (query, actor) => {
  const emp = await resolveEmployeeForActor(actor)
  const periodStart = query.periodStart || new Date()
  const periodEnd = query.periodEnd || periodStart
  return buildDivisionAutoSummary({
    department: emp.department,
    userId: actor.id,
    periodStart,
    periodEnd,
  })
}

const getReportsForExport = async (query, actor) => {
  const filter = buildReportFilter(query, actor)
  const reports = await EmployeeReport.find(filter)
    .populate('employeeId', 'employeeNumber fullName department position')
    .populate('reviewedBy', 'name')
    .sort({ department: 1, periodStart: -1, createdAt: -1 })
    .limit(500)
    .lean()

  const canReadAll = hasPermission(actor.permissions, 'hris:report:read_all')
  let compliance = null
  if (canReadAll) {
    compliance = await getReportCompliance({
      reportType: query.reportType || 'daily',
      periodStart: query.periodStart || new Date(),
      periodEnd: query.periodEnd || query.periodStart || new Date(),
      department: query.department || undefined,
    })
  }

  return { reports, compliance }
}

const createReport = async (payload, actor, context = {}) => {
  const emp = await resolveEmployeeForActor(actor)
  const reportNumber = await docNumberGenerator.generate('ER', 'hris')
  const systemSnapshot = await buildDivisionAutoSummary({
    department: emp.department,
    userId: actor.id,
    periodStart: payload.periodStart,
    periodEnd: payload.periodEnd,
  })

  const created = await EmployeeReport.create({
    reportNumber,
    employeeId: emp._id,
    userId: actor.id,
    department: emp.department,
    reportType: payload.reportType,
    periodStart: new Date(payload.periodStart),
    periodEnd: new Date(payload.periodEnd),
    achievements: payload.achievements,
    tasksCompleted: payload.tasksCompleted || [],
    blockers: payload.blockers || '',
    nextPlan: payload.nextPlan || '',
    attachments: payload.attachments || [],
    systemSnapshot,
    status: payload.status || 'submitted',
  })

  await auditLogService.record({
    userId: actor.id,
    action: 'CREATE',
    module: 'hris',
    entityType: 'EmployeeReport',
    entityId: created._id,
    after: { reportNumber, reportType: created.reportType },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return EmployeeReport.findById(created._id)
    .populate('employeeId', 'employeeNumber fullName department position')
    .lean()
}

const updateReport = async (id, payload, actor, context = {}) => {
  const report = await EmployeeReport.findOne({ _id: id, isDeleted: false })
  if (!report)
    throw new ApiError(404, 'Work report tidak ditemukan')

  const canReadAll = hasPermission(actor.permissions, 'hris:report:read_all')
  if (!canReadAll && String(report.userId) !== String(actor.id))
    throw new ApiError(403, 'Anda hanya dapat mengubah work report milik sendiri')
  if (report.status === 'reviewed')
    throw new ApiError(400, 'Work report yang sudah direview bersifat terkunci (read-only)')

  Object.assign(report, payload)
  if (payload.status === 'submitted' || !report.systemSnapshot) {
    report.systemSnapshot = await buildDivisionAutoSummary({
      department: report.department,
      userId: report.userId,
      periodStart: report.periodStart,
      periodEnd: report.periodEnd,
    })
  }
  await report.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'UPDATE',
    module: 'hris',
    entityType: 'EmployeeReport',
    entityId: report._id,
    after: { status: report.status },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return EmployeeReport.findById(report._id)
    .populate('employeeId', 'employeeNumber fullName department position')
    .lean()
}

const reviewReport = async (id, { rating, reviewNote = '' }, actor, context = {}) => {
  const report = await EmployeeReport.findOne({ _id: id, isDeleted: false })
  if (!report)
    throw new ApiError(404, 'Work report tidak ditemukan')

  report.status = 'reviewed'
  report.rating = rating
  report.reviewNote = reviewNote
  report.reviewedBy = actor.id
  report.reviewedAt = new Date()
  await report.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'APPROVE',
    module: 'hris',
    entityType: 'EmployeeReportReview',
    entityId: report._id,
    after: { rating, reviewNote },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return EmployeeReport.findById(report._id)
    .populate('employeeId', 'employeeNumber fullName department position')
    .populate('reviewedBy', 'name')
    .lean()
}

// =========================================================================
// 3. KPI TRACKING & DIRECTOR DASHBOARD (Weight <= 100%, Score Cap 120%)
// =========================================================================
const computeKpiScores = (targetValue, actualValue, weightPercent) => {
  const target = Number(targetValue || 0)
  const actual = Number(actualValue || 0)
  const weight = Number(weightPercent || 0)
  const achievementPercent = target > 0 ? Number(((actual / target) * 100).toFixed(2)) : 0
  const capped = Math.min(achievementPercent, 120)
  const weightedScore = Number(((capped / 100) * weight).toFixed(2))
  return { achievementPercent, weightedScore }
}

const validateKpiWeightLimit = async ({ period, scope, department, employeeId, newWeight, excludeId = null }) => {
  const filter = { period, scope, isDeleted: false }
  if (scope === 'individual')
    filter.employeeId = employeeId
  else
    filter.department = department

  if (excludeId)
    filter._id = { $ne: excludeId }

  const siblings = await KpiMetric.find(filter).select('weightPercent').lean()
  const existingWeight = siblings.reduce((s, k) => s + Number(k.weightPercent || 0), 0)
  if (existingWeight + Number(newWeight) > 100.001) {
    throw new ApiError(
      400,
      `Total bobot KPI untuk periode ${period} melebihi 100% (saat ini ${existingWeight}%, ditambah ${newWeight}%)`,
    )
  }
}

const listKpi = async (query, actor) => {
  const filter = { isDeleted: false }
  const canReadAll = hasPermission(actor.permissions, 'hris:kpi:read_all')

  if (!canReadAll) {
    const emp = await Employee.findOne({ userId: actor.id, isDeleted: false }).select('_id department').lean()
    if (!emp) return []
    filter.$or = [
      { scope: 'individual', employeeId: emp._id },
      { scope: 'department', department: emp.department },
    ]
  } else {
    if (query.scope) filter.scope = query.scope
    if (query.department) filter.department = query.department
    if (query.employeeId) filter.employeeId = query.employeeId
  }

  if (query.period)
    filter.period = query.period

  return KpiMetric.find(filter)
    .populate('employeeId', 'employeeNumber fullName department position')
    .populate('evaluatedBy', 'name')
    .sort({ period: -1, department: 1, createdAt: -1 })
    .lean()
}

const createKpi = async (payload, actor, context = {}) => {
  if (payload.scope === 'individual' && !payload.employeeId)
    throw new ApiError(400, 'Karyawan wajib dipilih untuk KPI individual')

  await validateKpiWeightLimit({
    period: payload.period,
    scope: payload.scope,
    department: payload.department,
    employeeId: payload.employeeId || null,
    newWeight: payload.weightPercent,
  })

  const { achievementPercent, weightedScore } = computeKpiScores(
    payload.targetValue,
    payload.actualValue || 0,
    payload.weightPercent,
  )

  const created = await KpiMetric.create({
    ...payload,
    employeeId: payload.scope === 'individual' ? payload.employeeId : null,
    achievementPercent,
    weightedScore,
    evaluatedBy: actor.id,
  })

  await auditLogService.record({
    userId: actor.id,
    action: 'CREATE',
    module: 'hris',
    entityType: 'KpiMetric',
    entityId: created._id,
    after: { period: created.period, title: created.title, weightPercent: created.weightPercent },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return KpiMetric.findById(created._id)
    .populate('employeeId', 'employeeNumber fullName department position')
    .lean()
}

const updateKpi = async (id, payload, actor, context = {}) => {
  const kpi = await KpiMetric.findOne({ _id: id, isDeleted: false })
  if (!kpi)
    throw new ApiError(404, 'Metrik KPI tidak ditemukan')

  const nextWeight = payload.weightPercent !== undefined ? payload.weightPercent : kpi.weightPercent
  if (payload.weightPercent !== undefined) {
    await validateKpiWeightLimit({
      period: kpi.period,
      scope: kpi.scope,
      department: kpi.department,
      employeeId: kpi.employeeId,
      newWeight: nextWeight,
      excludeId: kpi._id,
    })
  }

  Object.assign(kpi, payload)
  const { achievementPercent, weightedScore } = computeKpiScores(
    kpi.targetValue,
    kpi.actualValue,
    kpi.weightPercent,
  )
  kpi.achievementPercent = achievementPercent
  kpi.weightedScore = weightedScore
  kpi.evaluatedBy = actor.id
  await kpi.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'UPDATE',
    module: 'hris',
    entityType: 'KpiMetric',
    entityId: kpi._id,
    after: { actualValue: kpi.actualValue, weightedScore: kpi.weightedScore },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return KpiMetric.findById(kpi._id)
    .populate('employeeId', 'employeeNumber fullName department position')
    .lean()
}

const deleteKpi = async (id, actor, context = {}) => {
  const kpi = await KpiMetric.findOne({ _id: id, isDeleted: false })
  if (!kpi)
    throw new ApiError(404, 'Metrik KPI tidak ditemukan')

  kpi.isDeleted = true
  kpi.deletedAt = new Date()
  await kpi.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'DELETE',
    module: 'hris',
    entityType: 'KpiMetric',
    entityId: kpi._id,
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return { deleted: true }
}

const getKpiDashboard = async (query = {}) => {
  const period = query.period || new Date().toISOString().slice(0, 7)
  const metrics = await KpiMetric.find({ period, isDeleted: false })
    .populate('employeeId', 'employeeNumber fullName department position')
    .lean()

  const deptMap = new Map()
  const empMap = new Map()

  for (const m of metrics) {
    if (m.scope === 'department') {
      const cur = deptMap.get(m.department) || { department: m.department, totalWeight: 0, totalScore: 0, metricCount: 0 }
      cur.totalWeight += Number(m.weightPercent || 0)
      cur.totalScore += Number(m.weightedScore || 0)
      cur.metricCount += 1
      deptMap.set(m.department, cur)
    } else if (m.scope === 'individual' && m.employeeId) {
      const empId = String(m.employeeId._id)
      const cur = empMap.get(empId) || {
        employeeId: empId,
        employeeNumber: m.employeeId.employeeNumber,
        fullName: m.employeeId.fullName,
        department: m.employeeId.department,
        position: m.employeeId.position,
        totalWeight: 0,
        totalScore: 0,
        metricCount: 0,
      }
      cur.totalWeight += Number(m.weightPercent || 0)
      cur.totalScore += Number(m.weightedScore || 0)
      cur.metricCount += 1
      empMap.set(empId, cur)
    }
  }

  const departments = Array.from(deptMap.values())
    .map(d => ({ ...d, totalScore: Number(d.totalScore.toFixed(2)) }))
    .sort((a, b) => b.totalScore - a.totalScore)

  const employees = Array.from(empMap.values())
    .map(e => ({ ...e, totalScore: Number(e.totalScore.toFixed(2)) }))
    .sort((a, b) => b.totalScore - a.totalScore)

  return { period, departments, employees }
}

module.exports = {
  listLeaves,
  createLeave,
  cancelLeave,
  approveLeave,
  rejectLeave,
  listReports,
  getReportAutoSummaryForActor,
  getReportCompliance,
  getReportsForExport,
  createReport,
  updateReport,
  reviewReport,
  listKpi,
  createKpi,
  updateKpi,
  deleteKpi,
  getKpiDashboard,
}
