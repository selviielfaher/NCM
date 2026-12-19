const asyncHandler = require('../../utils/asyncHandler')
const { sendSuccess } = require('../../utils/apiResponse')
const auditLogService = require('./auditLog.service')

const list = asyncHandler(async (req, res) => {
  const { items, meta } = await auditLogService.listAuditLogs(req.query)

  return sendSuccess(res, {
    message: 'Daftar audit log berhasil diambil',
    data: items,
    meta,
  })
})

module.exports = {
  list,
}
