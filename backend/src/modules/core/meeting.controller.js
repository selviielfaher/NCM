const asyncHandler = require('../../utils/asyncHandler')
const { sendSuccess } = require('../../utils/apiResponse')
const meetingService = require('./meeting.service')

const getContext = req => ({
  ipAddress: req.ip || req.connection?.remoteAddress || '',
  userAgent: req.headers['user-agent'] || '',
})

const participants = asyncHandler(async (req, res) => {
  const data = await meetingService.listParticipants()
  return sendSuccess(res, { message: 'Daftar peserta berhasil diambil', data })
})

const list = asyncHandler(async (req, res) => {
  const data = await meetingService.listMeetings(req.query)
  return sendSuccess(res, { message: 'Jadwal meeting berhasil diambil', data })
})

const create = asyncHandler(async (req, res) => {
  const data = await meetingService.createMeeting(req.body, req.user, getContext(req))
  return sendSuccess(res, { statusCode: 201, message: 'Jadwal meeting berhasil dibuat', data })
})

const update = asyncHandler(async (req, res) => {
  const data = await meetingService.updateMeeting(req.params.id, req.body, req.user, getContext(req))
  return sendSuccess(res, { message: 'Jadwal meeting berhasil diperbarui', data })
})

const remove = asyncHandler(async (req, res) => {
  const data = await meetingService.deleteMeeting(req.params.id, req.user, getContext(req))
  return sendSuccess(res, { message: 'Jadwal meeting berhasil dihapus', data })
})

module.exports = {
  participants,
  list,
  create,
  update,
  remove,
}
