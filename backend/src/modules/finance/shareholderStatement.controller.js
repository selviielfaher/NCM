const asyncHandler = require('../../utils/asyncHandler')
const { sendSuccess } = require('../../utils/apiResponse')
const shareholderStatementService = require('./shareholderStatement.service')

const ctx = req => ({
  ipAddress: req.ip || req.connection?.remoteAddress || '',
  userAgent: req.headers['user-agent'] || '',
})

const listShareholders = asyncHandler(async (req, res) => {
  const data = await shareholderStatementService.listShareholders()
  return sendSuccess(res, { data })
})

const createShareholder = asyncHandler(async (req, res) => {
  const data = await shareholderStatementService.createShareholder(req.body, req.user, ctx(req))
  return sendSuccess(res, { statusCode: 201, message: 'Pemegang saham berhasil ditambahkan', data })
})

const updateShareholder = asyncHandler(async (req, res) => {
  const data = await shareholderStatementService.updateShareholder(req.params.id, req.body, req.user, ctx(req))
  return sendSuccess(res, { message: 'Data pemegang saham berhasil diperbarui', data })
})

const deleteShareholder = asyncHandler(async (req, res) => {
  const data = await shareholderStatementService.deleteShareholder(req.params.id, req.user, ctx(req))
  return sendSuccess(res, { message: 'Pemegang saham berhasil dihapus', data })
})

const listDividends = asyncHandler(async (req, res) => {
  const data = await shareholderStatementService.listDividends()
  return sendSuccess(res, { data })
})

const distributeDividend = asyncHandler(async (req, res) => {
  const data = await shareholderStatementService.distributeDividend(req.body, req.user, ctx(req))
  return sendSuccess(res, { statusCode: 201, message: 'Pembagian dividen berhasil dicatat & jurnal terbentuk', data })
})

const getCompanyStatements = asyncHandler(async (req, res) => {
  const data = await shareholderStatementService.getCompanyStatements(req.query)
  return sendSuccess(res, { data })
})

module.exports = {
  listShareholders,
  createShareholder,
  updateShareholder,
  deleteShareholder,
  listDividends,
  distributeDividend,
  getCompanyStatements,
}
