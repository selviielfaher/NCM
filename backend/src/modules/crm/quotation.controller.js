const asyncHandler = require('../../utils/asyncHandler')
const { sendSuccess } = require('../../utils/apiResponse')
const quotationService = require('./quotation.service')
const { streamQuotationPdf } = require('./quotationPdf.service')

const getContext = req => ({
  ipAddress: req.ip || req.connection?.remoteAddress || '',
  userAgent: req.headers['user-agent'] || '',
})

const list = asyncHandler(async (req, res) => {
  const { items, meta } = await quotationService.listQuotations(req.query, req.user)
  return sendSuccess(res, { message: 'Daftar quotation berhasil diambil', data: items, meta })
})

const getById = asyncHandler(async (req, res) => {
  const quotation = await quotationService.getQuotationById(req.params.id, req.user)
  return sendSuccess(res, { message: 'Detail quotation berhasil diambil', data: quotation })
})

const create = asyncHandler(async (req, res) => {
  const quotation = await quotationService.createQuotation(req.body, req.user, getContext(req))
  return sendSuccess(res, { statusCode: 201, message: 'Draft quotation berhasil dibuat', data: quotation })
})

const update = asyncHandler(async (req, res) => {
  const quotation = await quotationService.updateQuotation(req.params.id, req.body, req.user, getContext(req))
  return sendSuccess(res, { message: 'Quotation berhasil diperbarui', data: quotation })
})

const submit = asyncHandler(async (req, res) => {
  const quotation = await quotationService.submitQuotation(req.params.id, req.user, getContext(req))
  return sendSuccess(res, { message: 'Quotation diajukan untuk persetujuan Director', data: quotation })
})

const approve = asyncHandler(async (req, res) => {
  const quotation = await quotationService.approveQuotation(req.params.id, req.body || {}, req.user, getContext(req))
  return sendSuccess(res, { message: 'Quotation berhasil disetujui', data: quotation })
})

const reject = asyncHandler(async (req, res) => {
  const quotation = await quotationService.rejectQuotation(req.params.id, req.body, req.user, getContext(req))
  return sendSuccess(res, { message: 'Quotation ditolak', data: quotation })
})

const revise = asyncHandler(async (req, res) => {
  const quotation = await quotationService.reviseQuotation(req.params.id, req.body, req.user, getContext(req))
  return sendSuccess(res, { statusCode: 201, message: 'Revisi quotation baru berhasil dibuat', data: quotation })
})

const updateStatus = asyncHandler(async (req, res) => {
  const quotation = await quotationService.updateQuotationStatus(req.params.id, req.body, req.user, getContext(req))
  return sendSuccess(res, { message: 'Status quotation berhasil diperbarui', data: quotation })
})

const exportPdf = asyncHandler(async (req, res) => {
  const quotation = await quotationService.getQuotationForPdf(req.params.id, req.user)
  const includeSolutionOverride = req.query.includeSolution === 'true'
    ? true
    : (req.query.includeSolution === 'false' ? false : undefined)

  return await streamQuotationPdf(res, quotation, { includeSolution: includeSolutionOverride })
})

module.exports = {
  list,
  getById,
  create,
  update,
  submit,
  approve,
  reject,
  revise,
  updateStatus,
  exportPdf,
}
