const asyncHandler = require('../../utils/asyncHandler')
const { sendSuccess } = require('../../utils/apiResponse')
const userService = require('./user.service')

const getContext = req => ({
  ipAddress: req.ip || req.connection?.remoteAddress || '',
  userAgent: req.headers['user-agent'] || '',
})

const list = asyncHandler(async (req, res) => {
  const { items, meta } = await userService.listUsers(req.query)

  return sendSuccess(res, {
    message: 'Daftar pengguna berhasil diambil',
    data: items,
    meta,
  })
})

const getById = asyncHandler(async (req, res) => {
  const user = await userService.getUserById(req.params.id)

  return sendSuccess(res, {
    message: 'Detail pengguna berhasil diambil',
    data: user,
  })
})

const create = asyncHandler(async (req, res) => {
  const user = await userService.createUser(req.body, req.user, getContext(req))

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Pengguna baru berhasil ditambahkan',
    data: user,
  })
})

const update = asyncHandler(async (req, res) => {
  const user = await userService.updateUser(req.params.id, req.body, req.user, getContext(req))

  return sendSuccess(res, {
    message: 'Data pengguna berhasil diperbarui',
    data: user,
  })
})

const remove = asyncHandler(async (req, res) => {
  await userService.deleteUser(req.params.id, req.user, getContext(req))

  return sendSuccess(res, {
    message: 'Pengguna berhasil dihapus',
    data: null,
  })
})

module.exports = {
  list,
  getById,
  create,
  update,
  remove,
}
