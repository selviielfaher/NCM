const asyncHandler = require('../../utils/asyncHandler')
const { sendSuccess } = require('../../utils/apiResponse')
const roleService = require('./role.service')

const getContext = req => ({
  ipAddress: req.ip || req.connection?.remoteAddress || '',
  userAgent: req.headers['user-agent'] || '',
})

const list = asyncHandler(async (req, res) => {
  const { items, meta } = await roleService.listRoles(req.query)

  return sendSuccess(res, {
    message: 'Daftar role berhasil diambil',
    data: items,
    meta,
  })
})

const create = asyncHandler(async (req, res) => {
  const role = await roleService.createRole(req.body, req.user, getContext(req))

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Role baru berhasil ditambahkan',
    data: role,
  })
})

const update = asyncHandler(async (req, res) => {
  const role = await roleService.updateRole(req.params.id, req.body, req.user, getContext(req))

  return sendSuccess(res, {
    message: 'Role berhasil diperbarui',
    data: role,
  })
})

const remove = asyncHandler(async (req, res) => {
  await roleService.deleteRole(req.params.id, req.user, getContext(req))

  return sendSuccess(res, {
    message: 'Role berhasil dihapus',
    data: null,
  })
})

module.exports = {
  list,
  create,
  update,
  remove,
}
