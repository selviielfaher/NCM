const asyncHandler = require('../../utils/asyncHandler')
const { sendSuccess } = require('../../utils/apiResponse')
const itemService = require('./item.service')

const getContext = req => ({
  ipAddress: req.ip || req.connection?.remoteAddress || '',
  userAgent: req.headers['user-agent'] || '',
})

const list = asyncHandler(async (req, res) => {
  const { items, meta } = await itemService.listItems(req.query, req.user)
  return sendSuccess(res, { message: 'Daftar katalog produk berhasil diambil', data: items, meta })
})

const getById = asyncHandler(async (req, res) => {
  const item = await itemService.getItemById(req.params.id, req.user)
  return sendSuccess(res, { message: 'Detail produk berhasil diambil', data: item })
})

const create = asyncHandler(async (req, res) => {
  const item = await itemService.createItem(req.body, req.user, getContext(req))
  return sendSuccess(res, { statusCode: 201, message: 'Produk baru berhasil ditambahkan', data: item })
})

const update = asyncHandler(async (req, res) => {
  const item = await itemService.updateItem(req.params.id, req.body, req.user, getContext(req))
  return sendSuccess(res, { message: 'Data produk berhasil diperbarui', data: item })
})

const remove = asyncHandler(async (req, res) => {
  await itemService.deleteItem(req.params.id, req.user, getContext(req))
  return sendSuccess(res, { message: 'Produk berhasil dihapus', data: null })
})

module.exports = {
  list,
  getById,
  create,
  update,
  remove,
}
