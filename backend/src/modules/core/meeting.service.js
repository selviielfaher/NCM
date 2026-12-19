const Meeting = require('./meeting.model')
const User = require('./user.model')
const auditLogService = require('./auditLog.service')
const ApiError = require('../../utils/apiError')
const { hasPermission } = require('../../middlewares/rbac.middleware')

const listParticipants = async () => {
  return User.find({ isDeleted: false, isActive: true })
    .select('name email phone avatarUrl')
    .sort({ name: 1 })
    .lean()
}

const listMeetings = async (query = {}) => {
  const filter = { isDeleted: false }

  if (query.category)
    filter.category = query.category
  if (query.status)
    filter.status = query.status

  if (query.start && query.end) {
    filter.startAt = { $lte: new Date(query.end) }
    filter.endAt = { $gte: new Date(query.start) }
  }

  return Meeting.find(filter)
    .populate('organizerId', 'name email')
    .populate('participantIds', 'name email')
    .populate('clientId', 'code companyName')
    .populate('leadId', 'leadNumber title')
    .sort({ startAt: 1 })
    .lean()
}

const getMeetingById = async id => {
  const meeting = await Meeting.findOne({ _id: id, isDeleted: false })
    .populate('organizerId', 'name email')
    .populate('participantIds', 'name email')
    .populate('clientId', 'code companyName')
    .populate('leadId', 'leadNumber title')
    .lean()

  if (!meeting)
    throw new ApiError(404, 'Jadwal meeting tidak ditemukan')

  return meeting
}

const createMeeting = async (payload, actor, context = {}) => {
  const startAt = new Date(payload.startAt)
  const endAt = new Date(payload.endAt || payload.startAt)
  if (endAt < startAt)
    throw new ApiError(400, 'Waktu selesai tidak boleh lebih awal dari waktu mulai')

  const created = await Meeting.create({
    title: payload.title,
    category: payload.category || 'internal',
    startAt,
    endAt,
    allDay: Boolean(payload.allDay),
    location: payload.location || '',
    meetingUrl: payload.meetingUrl || '',
    description: payload.description || '',
    organizerId: actor.id,
    participantIds: Array.isArray(payload.participantIds) ? payload.participantIds : [],
    clientId: payload.clientId || null,
    leadId: payload.leadId || null,
    status: payload.status || 'scheduled',
  })

  await auditLogService.record({
    userId: actor.id,
    action: 'CREATE',
    module: 'core',
    entityType: 'Meeting',
    entityId: created._id,
    after: { title: created.title, startAt: created.startAt, category: created.category },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return getMeetingById(created._id)
}

const canManageMeeting = (meeting, actor) => {
  if (hasPermission(actor.permissions, '*'))
    return true
  if (meeting.organizerId?.toString() === actor.id)
    return true
  return (meeting.participantIds || []).some(pid => pid.toString() === actor.id)
}

const updateMeeting = async (id, payload, actor, context = {}) => {
  const meeting = await Meeting.findOne({ _id: id, isDeleted: false })
  if (!meeting)
    throw new ApiError(404, 'Jadwal meeting tidak ditemukan')

  if (!canManageMeeting(meeting, actor))
    throw new ApiError(403, 'Hanya penyelenggara atau peserta yang dapat mengubah jadwal meeting ini')

  const nextStart = payload.startAt ? new Date(payload.startAt) : meeting.startAt
  const nextEnd = payload.endAt ? new Date(payload.endAt) : meeting.endAt
  if (nextEnd < nextStart)
    throw new ApiError(400, 'Waktu selesai tidak boleh lebih awal dari waktu mulai')

  const fields = ['title', 'category', 'allDay', 'location', 'meetingUrl', 'description', 'status']
  for (const f of fields) {
    if (payload[f] !== undefined)
      meeting[f] = payload[f]
  }
  if (payload.startAt !== undefined)
    meeting.startAt = nextStart
  if (payload.endAt !== undefined)
    meeting.endAt = nextEnd
  if (payload.participantIds !== undefined)
    meeting.participantIds = Array.isArray(payload.participantIds) ? payload.participantIds : []
  if (payload.clientId !== undefined)
    meeting.clientId = payload.clientId || null
  if (payload.leadId !== undefined)
    meeting.leadId = payload.leadId || null

  await meeting.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'UPDATE',
    module: 'core',
    entityType: 'Meeting',
    entityId: meeting._id,
    after: { title: meeting.title, startAt: meeting.startAt, status: meeting.status },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return getMeetingById(meeting._id)
}

const deleteMeeting = async (id, actor, context = {}) => {
  const meeting = await Meeting.findOne({ _id: id, isDeleted: false })
  if (!meeting)
    throw new ApiError(404, 'Jadwal meeting tidak ditemukan')

  const isAdminOrOrganizer = hasPermission(actor.permissions, '*') || meeting.organizerId?.toString() === actor.id
  if (!isAdminOrOrganizer)
    throw new ApiError(403, 'Hanya penyelenggara atau Super Admin yang dapat menghapus jadwal meeting ini')

  meeting.isDeleted = true
  meeting.deletedAt = new Date()
  await meeting.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'DELETE',
    module: 'core',
    entityType: 'Meeting',
    entityId: meeting._id,
    after: { isDeleted: true },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return { deleted: true }
}

module.exports = {
  listParticipants,
  listMeetings,
  getMeetingById,
  createMeeting,
  updateMeeting,
  deleteMeeting,
}
