const asyncHandler = require('../../utils/asyncHandler')
const { sendSuccess } = require('../../utils/apiResponse')
const budgetPettyCashService = require('./budgetPettyCash.service')

const getContext = req => ({
  ipAddress: req.ip || req.connection?.remoteAddress || '',
  userAgent: req.headers['user-agent'] || '',
})

const listBudgets = asyncHandler(async (req, res) => {
  const data = await budgetPettyCashService.listBudgets(req.query)
  return sendSuccess(res, { message: 'Daftar anggaran operasional berhasil diambil', data })
})

const getAnnualBudgets = asyncHandler(async (req, res) => {
  const data = await budgetPettyCashService.getAnnualBudgets(req.query)
  return sendSuccess(res, { message: 'Ringkasan anggaran OpEx tahunan berhasil diambil', data })
})

const upsertAnnualBudget = asyncHandler(async (req, res) => {
  const data = await budgetPettyCashService.upsertAnnualBudget(req.body, req.user, getContext(req))
  return sendSuccess(res, { statusCode: 201, message: 'Anggaran OpEx tahunan (12 bulan) berhasil disimpan', data })
})

const upsertBudget = asyncHandler(async (req, res) => {
  const data = await budgetPettyCashService.upsertBudget(req.body, req.user, getContext(req))
  return sendSuccess(res, { statusCode: 201, message: 'Anggaran operasional berhasil disimpan', data })
})

const deleteBudget = asyncHandler(async (req, res) => {
  const data = await budgetPettyCashService.deleteBudget(req.params.id, req.user, getContext(req))
  return sendSuccess(res, { message: 'Anggaran operasional berhasil dihapus', data })
})

const deleteAnnualBudget = asyncHandler(async (req, res) => {
  const data = await budgetPettyCashService.deleteAnnualBudget(req.query, req.user, getContext(req))
  return sendSuccess(res, { message: 'Anggaran OpEx tahunan berhasil dihapus', data })
})

const getPettyCashOverview = asyncHandler(async (req, res) => {
  const data = await budgetPettyCashService.getPettyCashOverview(req.query)
  return sendSuccess(res, { message: 'Data Petty Cash berhasil diambil', data })
})

const topupPettyCash = asyncHandler(async (req, res) => {
  const data = await budgetPettyCashService.topupPettyCash(req.body, req.user, getContext(req))
  return sendSuccess(res, { statusCode: 201, message: 'Top-Up Petty Cash berhasil dicatat', data })
})

const recordPettyCashExpense = asyncHandler(async (req, res) => {
  const data = await budgetPettyCashService.recordPettyCashExpense(req.body, req.user, getContext(req))
  return sendSuccess(res, { statusCode: 201, message: 'Pengeluaran Petty Cash berhasil dicatat', data })
})

module.exports = {
  listBudgets,
  getAnnualBudgets,
  upsertBudget,
  upsertAnnualBudget,
  deleteBudget,
  deleteAnnualBudget,
  getPettyCashOverview,
  topupPettyCash,
  recordPettyCashExpense,
}
