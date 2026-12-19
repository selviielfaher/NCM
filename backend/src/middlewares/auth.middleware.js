const jwt = require('jsonwebtoken')
const env = require('../config/env')
const ApiError = require('../utils/apiError')
const asyncHandler = require('../utils/asyncHandler')
const User = require('../modules/core/user.model')

const flattenPermissions = roles => {
  const permissionSet = new Set()
  for (const role of roles || []) {
    if (!role || role.isDeleted)
      continue
    for (const perm of role.permissions || []) {
      if (perm)
        permissionSet.add(perm)
    }
  }
  return Array.from(permissionSet)
}

const verifyToken = asyncHandler(async (req, res, next) => {
  const authHeader = req.headers.authorization || ''
  if (!authHeader.startsWith('Bearer '))
    throw new ApiError(401, 'Token autentikasi tidak ditemukan')

  const token = authHeader.slice(7).trim()
  if (!token)
    throw new ApiError(401, 'Token autentikasi tidak valid')

  let decoded
  try {
    decoded = jwt.verify(token, env.jwtSecret)
  } catch (err) {
    if (err.name === 'TokenExpiredError')
      throw new ApiError(401, 'Sesi token telah kedaluwarsa')
    throw new ApiError(401, 'Token autentikasi tidak valid')
  }

  const user = await User.findOne({ _id: decoded.sub, isDeleted: false })
    .populate({
      path: 'roles',
      match: { isDeleted: false },
      select: 'code name permissions isSystem',
    })

  if (!user)
    throw new ApiError(401, 'Akun pengguna tidak ditemukan')

  if (!user.isActive)
    throw new ApiError(403, 'Akun Anda sedang dinonaktifkan. Hubungi administrator.')

  const permissions = flattenPermissions(user.roles)

  req.user = {
    id: user._id.toString(),
    _id: user._id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    avatarUrl: user.avatarUrl,
    employeeId: user.employeeId ? user.employeeId.toString() : null,
    roles: user.roles.map(r => ({ id: r._id.toString(), code: r.code, name: r.name })),
    permissions,
  }

  return next()
})

module.exports = {
  verifyToken,
  flattenPermissions,
}
