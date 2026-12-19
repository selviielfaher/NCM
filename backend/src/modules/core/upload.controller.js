const asyncHandler = require('../../utils/asyncHandler')
const { sendSuccess } = require('../../utils/apiResponse')
const uploadService = require('./upload.service')

const uploadSingle = asyncHandler(async (req, res) => {
  const result = uploadService.buildFilePayload(req)

  return sendSuccess(res, {
    statusCode: 201,
    message: 'File berhasil diunggah',
    data: result,
  })
})

module.exports = {
  uploadSingle,
}
