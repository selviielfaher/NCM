const asyncHandler = require('../../utils/asyncHandler')
const { sendSuccess } = require('../../utils/apiResponse')
const dashboardService = require('./dashboard.service')

const getExecutive = asyncHandler(async (req, res) => {
  const data = await dashboardService.getExecutiveDashboard()
  return sendSuccess(res, { data })
})

const getPersonal = asyncHandler(async (req, res) => {
  const data = await dashboardService.getPersonalDashboard(req.user)
  return sendSuccess(res, { data })
})

module.exports = {
  getExecutive,
  getPersonal,
}
