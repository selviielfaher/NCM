const Joi = require('joi')
const asyncHandler = require('../../utils/asyncHandler')
const { sendSuccess } = require('../../utils/apiResponse')
const deletionRequestService = require('./deletionRequest.service')

const objectId = Joi.string().pattern(/^[0-9a-fA-F]{24}$/)

const idParamSchema = Joi.object({ id: objectId.required() })

const createDeleteRequestSchema = Joi.object({
  module: Joi.string().valid('core', 'crm', 'project', 'inventory', 'finance', 'hris').required(),
  entityType: Joi.string().valid(
    'Client',
    'Lead',
    'MarketingMaterial',
    'Project',
    'ProjectBoq',
    'Milestone',
    'Task',
    'WorkReport',
    'Item',
    'KpiMetric',
  ).required(),
  entityId: objectId.required(),
  entityLabel: Joi.string().trim().min(1).max(200).required(),
  reason: Joi.string().trim().min(3).max(500).required(),
})

const reviewDeleteRequestSchema = Joi.object({
  reviewNote: Joi.string().trim().max(500).allow('', null).default(''),
})

const reqContext = req => ({
  ipAddress: req.ip,
  userAgent: req.get('user-agent') || '',
})

const list = asyncHandler(async (req, res) => {
  const { items, meta } = await deletionRequestService.listRequests(req.query, req.user)
  return sendSuccess(res, { data: items, meta })
})

const create = asyncHandler(async (req, res) => {
  const data = await deletionRequestService.createRequest(req.body, req.user, reqContext(req))
  return sendSuccess(res, { statusCode: 201, message: 'Permintaan hapus berhasil diajukan untuk persetujuan Manager/PM/Director', data })
})

const approve = asyncHandler(async (req, res) => {
  const data = await deletionRequestService.approveRequest(req.params.id, req.body, req.user, reqContext(req))
  return sendSuccess(res, { message: 'Permintaan hapus disetujui dan data berhasil dihapus (soft delete)', data })
})

const reject = asyncHandler(async (req, res) => {
  const data = await deletionRequestService.rejectRequest(req.params.id, req.body, req.user, reqContext(req))
  return sendSuccess(res, { message: 'Permintaan hapus ditolak', data })
})

module.exports = {
  idParamSchema,
  createDeleteRequestSchema,
  reviewDeleteRequestSchema,
  list,
  create,
  approve,
  reject,
}
