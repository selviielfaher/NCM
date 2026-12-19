const Employee = require('./employee.model')
const Attendance = require('./attendance.model')
const User = require('../core/user.model')
const Project = require('../project/project.model')
const auditLogService = require('../core/auditLog.service')
const docNumberGenerator = require('../../utils/docNumberGenerator')
const { runInTransaction } = require('../../utils/transactionHelper')
const ApiError = require('../../utils/apiError')
const { hasPermission } = require('../../middlewares/rbac.middleware')
const { parseListQuery, buildMeta } = require('../../utils/queryHelper')

const SENSITIVE_FIELDS = [
  'baseSalary',
  'fixedAllowance',
  'siteAllowancePerDay',
  'bankName',
  'bankAccountNumber',
  'bankAccountHolder',
  'npwp',
  'ptkpStatus',
  'bpjsHealthNumber',
  'bpjsEmploymentNumber',
]

const sanitizeEmployee = (emp, actor) => {
  if (!emp) return emp
  const canReadSalary = hasPermission(actor.permissions, 'hris:employee:read_salary')
  const ownerId = emp.userId?._id ? String(emp.userId._id) : String(emp.userId || '')
  if (canReadSalary || ownerId === String(actor.id))
    return emp

  const clone = { ...emp }
  for (const field of SENSITIVE_FIELDS)
    delete clone[field]
  return clone
}

// Normalisasi tanggal hari ini ke 00:00:00 WIB (UTC+7)
const getTodayWibDate = () => {
  const now = new Date()
  const wibOffsetMs = 7 * 60 * 60 * 1000
  const wibNow = new Date(now.getTime() + wibOffsetMs)
  const y = wibNow.getUTCFullYear()
  const m = wibNow.getUTCMonth()
  const d = wibNow.getUTCDate()
  return new Date(Date.UTC(y, m, d) - wibOffsetMs)
}

// ---- Employees ----
const listEmployees = async (query, actor) => {
  const { page, limit, skip, sort } = parseListQuery(query, ['createdAt', 'fullName', 'employeeNumber', 'joinDate'])
  const filter = { isDeleted: false }

  if (query.department)
    filter.department = query.department
  if (query.status)
    filter.status = query.status
  if (query.search) {
    const rx = new RegExp(query.search, 'i')
    filter.$or = [{ fullName: rx }, { employeeNumber: rx }, { position: rx }]
  }

  const [rows, total] = await Promise.all([
    Employee.find(filter)
      .populate('userId', 'name email phone isActive')
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    Employee.countDocuments(filter),
  ])

  return {
    items: rows.map(emp => sanitizeEmployee(emp, actor)),
    meta: buildMeta({ page, limit, total }),
  }
}

const getEmployeeById = async (id, actor) => {
  const emp = await Employee.findOne({ _id: id, isDeleted: false })
    .populate('userId', 'name email phone isActive roles')
    .lean()
  if (!emp)
    throw new ApiError(404, 'Data karyawan tidak ditemukan')

  return sanitizeEmployee(emp, actor)
}

const createEmployee = async (payload, actor, context = {}) => {
  const user = await User.findOne({ _id: payload.userId, isDeleted: false }).lean()
  if (!user)
    throw new ApiError(404, 'Akun pengguna (User) tidak ditemukan')

  const existing = await Employee.findOne({ userId: payload.userId, isDeleted: false }).lean()
  if (existing)
    throw new ApiError(409, 'User ini sudah terhubung dengan data karyawan lain')

  const employeeNumber = await docNumberGenerator.generate('EMP', 'hris')

  const createdId = await runInTransaction(async session => {
    const opts = session ? { session } : {}
    const [created] = await Employee.create([{
      ...payload,
      employeeNumber,
      resignDate: payload.resignDate || null,
    }], opts)

    await User.updateOne({ _id: payload.userId }, { $set: { employeeId: created._id } }, opts)
    return created._id
  })

  await auditLogService.record({
    userId: actor.id,
    action: 'CREATE',
    module: 'hris',
    entityType: 'Employee',
    entityId: createdId,
    after: { employeeNumber, fullName: payload.fullName, department: payload.department },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return getEmployeeById(createdId, actor)
}

const updateEmployee = async (id, payload, actor, context = {}) => {
  const emp = await Employee.findOne({ _id: id, isDeleted: false })
  if (!emp)
    throw new ApiError(404, 'Data karyawan tidak ditemukan')

  Object.assign(emp, payload)
  if (payload.resignDate === '')
    emp.resignDate = null
  await emp.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'UPDATE',
    module: 'hris',
    entityType: 'Employee',
    entityId: emp._id,
    after: { fullName: emp.fullName, department: emp.department, status: emp.status },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return getEmployeeById(emp._id, actor)
}

// ---- Attendances (Fleksibel GPS + Selfie, tanpa penalti late) ----
const resolveEmployeeForActor = async actor => {
  const emp = await Employee.findOne({ userId: actor.id, isDeleted: false }).lean()
  if (!emp)
    throw new ApiError(400, 'Akun Anda belum terhubung dengan profil Master Karyawan. Hubungi HR terlebih dahulu.')
  return emp
}

const listAttendances = async (query, actor) => {
  const { page, limit, skip, sort } = parseListQuery(query, ['attendanceDate', 'createdAt'])
  const filter = {}
  const canReadAll = hasPermission(actor.permissions, 'hris:attendance:read_all')

  if (!canReadAll) {
    filter.userId = actor.id
  } else if (query.employeeId) {
    filter.employeeId = query.employeeId
  }

  if (query.workType)
    filter.workType = query.workType
  if (query.projectId)
    filter.projectId = query.projectId
  if (query.startDate || query.endDate) {
    filter.attendanceDate = {}
    if (query.startDate) filter.attendanceDate.$gte = new Date(query.startDate)
    if (query.endDate) {
      const end = new Date(query.endDate)
      end.setHours(23, 59, 59, 999)
      filter.attendanceDate.$lte = end
    }
  }

  const [items, total] = await Promise.all([
    Attendance.find(filter)
      .populate('employeeId', 'employeeNumber fullName department position')
      .populate('projectId', 'projectNumber name')
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    Attendance.countDocuments(filter),
  ])

  return { items, meta: buildMeta({ page, limit, total }) }
}

const clockIn = async (payload, actor, context = {}) => {
  const emp = await resolveEmployeeForActor(actor)

  if (payload.workType === 'onsite_project') {
    if (!payload.projectId)
      throw new ApiError(400, 'Proyek wajib dipilih untuk absensi Onsite Project')
    const proj = await Project.findOne({ _id: payload.projectId, isDeleted: false }).select('_id').lean()
    if (!proj)
      throw new ApiError(404, 'Proyek tidak ditemukan')
  }

  const attendanceDate = getTodayWibDate()
  const existing = await Attendance.findOne({ employeeId: emp._id, attendanceDate }).lean()
  if (existing && existing.clockIn?.time)
    throw new ApiError(409, 'Anda sudah melakukan Check-In hari ini')

  const serverTime = new Date()
  const doc = await Attendance.findOneAndUpdate(
    { employeeId: emp._id, attendanceDate },
    {
      $set: {
        employeeId: emp._id,
        userId: actor.id,
        attendanceDate,
        workType: payload.workType || 'remote',
        projectId: payload.workType === 'onsite_project' ? payload.projectId : null,
        clockIn: {
          time: serverTime,
          lat: payload.lat,
          lng: payload.lng,
          accuracyMeters: payload.accuracyMeters ?? null,
          photoUrl: payload.photoUrl,
        },
        status: 'present',
        notes: payload.notes || '',
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  )
    .populate('employeeId', 'employeeNumber fullName department')
    .populate('projectId', 'projectNumber name')
    .lean()

  await auditLogService.record({
    userId: actor.id,
    action: 'CREATE',
    module: 'hris',
    entityType: 'AttendanceClockIn',
    entityId: doc._id,
    after: { workType: doc.workType, projectId: doc.projectId?._id || null },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return doc
}

const clockOut = async (payload, actor, context = {}) => {
  const emp = await resolveEmployeeForActor(actor)
  const attendanceDate = getTodayWibDate()

  const doc = await Attendance.findOne({ employeeId: emp._id, attendanceDate })
  if (!doc || !doc.clockIn?.time)
    throw new ApiError(400, 'Anda belum melakukan Check-In hari ini')
  if (doc.clockOut?.time)
    throw new ApiError(409, 'Anda sudah melakukan Check-Out hari ini')

  doc.clockOut = {
    time: new Date(),
    lat: payload.lat,
    lng: payload.lng,
    accuracyMeters: payload.accuracyMeters ?? null,
    photoUrl: payload.photoUrl,
  }
  if (payload.overtimeMinutes !== undefined)
    doc.overtimeMinutes = payload.overtimeMinutes
  if (payload.notes)
    doc.notes = doc.notes ? `${doc.notes} | ${payload.notes}` : payload.notes
  await doc.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'UPDATE',
    module: 'hris',
    entityType: 'AttendanceClockOut',
    entityId: doc._id,
    after: { overtimeMinutes: doc.overtimeMinutes },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return Attendance.findById(doc._id)
    .populate('employeeId', 'employeeNumber fullName department')
    .populate('projectId', 'projectNumber name')
    .lean()
}

module.exports = {
  resolveEmployeeForActor,
  listEmployees,
  getEmployeeById,
  createEmployee,
  updateEmployee,
  listAttendances,
  clockIn,
  clockOut,
}
