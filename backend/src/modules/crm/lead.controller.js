const asyncHandler = require('../../utils/asyncHandler')
const { sendSuccess } = require('../../utils/apiResponse')
const leadService = require('./lead.service')

const getContext = req => ({
  ipAddress: req.ip || req.connection?.remoteAddress || '',
  userAgent: req.headers['user-agent'] || '',
})

const list = asyncHandler(async (req, res) => {
  const { items, meta } = await leadService.listLeads(req.query, req.user)
  return sendSuccess(res, { message: 'Daftar leads berhasil diambil', data: items, meta })
})

const getById = asyncHandler(async (req, res) => {
  const lead = await leadService.getLeadById(req.params.id, req.user)
  return sendSuccess(res, { message: 'Detail lead berhasil diambil', data: lead })
})

const create = asyncHandler(async (req, res) => {
  const lead = await leadService.createLead(req.body, req.user, getContext(req))
  return sendSuccess(res, { statusCode: 201, message: 'Lead baru berhasil ditambahkan', data: lead })
})

const update = asyncHandler(async (req, res) => {
  const lead = await leadService.updateLead(req.params.id, req.body, req.user, getContext(req))
  return sendSuccess(res, { message: 'Data lead berhasil diperbarui', data: lead })
})

const updateStage = asyncHandler(async (req, res) => {
  const lead = await leadService.updateLeadStage(req.params.id, req.body, req.user, getContext(req))
  return sendSuccess(res, { message: 'Stage lead berhasil diperbarui', data: lead })
})

const addActivity = asyncHandler(async (req, res) => {
  const lead = await leadService.addActivity(req.params.id, req.body, req.user, getContext(req))
  return sendSuccess(res, { statusCode: 201, message: 'Aktivitas follow-up berhasil ditambahkan', data: lead })
})

const convertToProject = asyncHandler(async (req, res) => {
  const result = await leadService.convertToProject(req.params.id, req.user, getContext(req))
  return sendSuccess(res, { message: 'Lead siap dikonversi menjadi proyek', data: result })
})

const remove = asyncHandler(async (req, res) => {
  await leadService.deleteLead(req.params.id, req.user, getContext(req))
  return sendSuccess(res, { message: 'Lead berhasil dihapus', data: null })
})

module.exports = {
  list,
  getById,
  create,
  update,
  updateStage,
  addActivity,
  convertToProject,
  remove,
}
