const asyncHandler = require('../../utils/asyncHandler')
const { sendSuccess } = require('../../utils/apiResponse')
const marketingMaterialService = require('./marketingMaterial.service')

const getContext = req => ({
  ipAddress: req.ip || req.connection?.remoteAddress || '',
  userAgent: req.headers['user-agent'] || '',
})

const list = asyncHandler(async (req, res) => {
  const { items, meta } = await marketingMaterialService.listMaterials(req.query, req.user)
  return sendSuccess(res, { message: 'Daftar materi marketing berhasil diambil', data: items, meta })
})

const create = asyncHandler(async (req, res) => {
  const material = await marketingMaterialService.createMaterial(req.body, req.user, getContext(req))
  return sendSuccess(res, { statusCode: 201, message: 'Materi marketing berhasil ditambahkan', data: material })
})

const update = asyncHandler(async (req, res) => {
  const material = await marketingMaterialService.updateMaterial(req.params.id, req.body, req.user, getContext(req))
  return sendSuccess(res, { message: 'Materi marketing berhasil diperbarui', data: material })
})

const download = asyncHandler(async (req, res) => {
  const result = await marketingMaterialService.trackDownload(req.params.id, req.user)
  return sendSuccess(res, { message: 'Link unduhan materi siap', data: result })
})

const remove = asyncHandler(async (req, res) => {
  await marketingMaterialService.deleteMaterial(req.params.id, req.user, getContext(req))
  return sendSuccess(res, { message: 'Materi marketing berhasil dihapus', data: null })
})

module.exports = {
  list,
  create,
  update,
  download,
  remove,
}
