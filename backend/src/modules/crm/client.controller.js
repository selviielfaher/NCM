const asyncHandler = require('../../utils/asyncHandler')
const { sendSuccess } = require('../../utils/apiResponse')
const clientService = require('./client.service')

const getContext = req => ({
  ipAddress: req.ip || req.connection?.remoteAddress || '',
  userAgent: req.headers['user-agent'] || '',
})

const list = asyncHandler(async (req, res) => {
  const { items, meta } = await clientService.listClients(req.query, req.user)
  return sendSuccess(res, { message: 'Daftar klien berhasil diambil', data: items, meta })
})

const getById = asyncHandler(async (req, res) => {
  const client = await clientService.getClientById(req.params.id, req.user)
  return sendSuccess(res, { message: 'Detail klien berhasil diambil', data: client })
})

const create = asyncHandler(async (req, res) => {
  const client = await clientService.createClient(req.body, req.user, getContext(req))
  return sendSuccess(res, { statusCode: 201, message: 'Klien baru berhasil ditambahkan', data: client })
})

const update = asyncHandler(async (req, res) => {
  const client = await clientService.updateClient(req.params.id, req.body, req.user, getContext(req))
  return sendSuccess(res, { message: 'Data klien berhasil diperbarui', data: client })
})

const remove = asyncHandler(async (req, res) => {
  await clientService.deleteClient(req.params.id, req.user, getContext(req))
  return sendSuccess(res, { message: 'Klien berhasil dihapus', data: null })
})

module.exports = {
  list,
  getById,
  create,
  update,
  remove,
}
