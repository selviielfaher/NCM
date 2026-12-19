const bcrypt = require('bcryptjs')
const User = require('./user.model')
const Role = require('./role.model')
const RefreshToken = require('../auth/refreshToken.model')
const auditLogService = require('./auditLog.service')
const ApiError = require('../../utils/apiError')
const { parseListQuery, buildMeta, escapeRegex } = require('../../utils/queryHelper')

const SALT_ROUNDS = 10

const listUsers = async query => {
  const { page, limit, skip, search, sort } = parseListQuery(query, [
    'createdAt',
    'name',
    'email',
    'lastLoginAt',
  ])

  const filter = { isDeleted: false }

  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i')
    filter.$or = [{ name: regex }, { email: regex }, { phone: regex }]
  }

  if (query.isActive !== undefined && query.isActive !== '')
    filter.isActive = query.isActive === 'true' || query.isActive === true

  if (query.role) {
    const roleDoc = await Role.findOne({
      $or: [{ code: String(query.role).toLowerCase() }, { _id: query.role.match(/^[0-9a-fA-F]{24}$/) ? query.role : null }],
      isDeleted: false,
    }).lean()

    if (roleDoc)
      filter.roles = roleDoc._id
    else
      return { items: [], meta: buildMeta({ page, limit, total: 0 }) }
  }

  const [items, total] = await Promise.all([
    User.find(filter)
      .populate({ path: 'roles', match: { isDeleted: false }, select: 'code name' })
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    User.countDocuments(filter),
  ])

  return {
    items,
    meta: buildMeta({ page, limit, total }),
  }
}

const getUserById = async id => {
  const user = await User.findOne({ _id: id, isDeleted: false })
    .populate({ path: 'roles', match: { isDeleted: false }, select: 'code name permissions' })
    .lean()

  if (!user)
    throw new ApiError(404, 'Pengguna tidak ditemukan')

  return user
}

const createUser = async (payload, actor, context = {}) => {
  const existing = await User.findOne({ email: payload.email.toLowerCase(), isDeleted: false }).lean()
  if (existing)
    throw new ApiError(409, 'Email sudah terdaftar di sistem')

  const validRoles = await Role.find({ _id: { $in: payload.roles }, isDeleted: false }).select('_id').lean()
  if (validRoles.length !== payload.roles.length)
    throw new ApiError(400, 'Satu atau lebih role tidak valid')

  const passwordHash = await bcrypt.hash(payload.password, SALT_ROUNDS)

  const created = await User.create({
    name: payload.name,
    email: payload.email.toLowerCase(),
    passwordHash,
    phone: payload.phone || '',
    avatarUrl: payload.avatarUrl || null,
    roles: payload.roles,
    isActive: payload.isActive !== undefined ? payload.isActive : true,
  })

  await auditLogService.record({
    userId: actor.id,
    action: 'CREATE',
    module: 'core',
    entityType: 'User',
    entityId: created._id,
    after: { name: created.name, email: created.email, roles: created.roles, isActive: created.isActive },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return getUserById(created._id)
}

const updateUser = async (id, payload, actor, context = {}) => {
  const user = await User.findOne({ _id: id, isDeleted: false })
  if (!user)
    throw new ApiError(404, 'Pengguna tidak ditemukan')

  const before = {
    name: user.name,
    email: user.email,
    phone: user.phone,
    roles: user.roles,
    isActive: user.isActive,
  }

  if (payload.email && payload.email.toLowerCase() !== user.email) {
    const dup = await User.findOne({
      email: payload.email.toLowerCase(),
      isDeleted: false,
      _id: { $ne: id },
    }).lean()
    if (dup)
      throw new ApiError(409, 'Email sudah digunakan oleh pengguna lain')
    user.email = payload.email.toLowerCase()
  }

  if (payload.roles) {
    const validRoles = await Role.find({ _id: { $in: payload.roles }, isDeleted: false }).select('_id').lean()
    if (validRoles.length !== payload.roles.length)
      throw new ApiError(400, 'Satu atau lebih role tidak valid')
    user.roles = payload.roles
  }

  if (payload.name !== undefined)
    user.name = payload.name
  if (payload.phone !== undefined)
    user.phone = payload.phone || ''
  if (payload.avatarUrl !== undefined)
    user.avatarUrl = payload.avatarUrl || null
  if (payload.password)
    user.passwordHash = await bcrypt.hash(payload.password, SALT_ROUNDS)

  if (payload.isActive !== undefined) {
    if (id === actor.id && payload.isActive === false)
      throw new ApiError(400, 'Anda tidak dapat menonaktifkan akun Anda sendiri')
    user.isActive = payload.isActive
  }

  await user.save()

  // Jika user dinonaktifkan, cabut seluruh refresh token aktifnya
  if (payload.isActive === false) {
    await RefreshToken.updateMany(
      { userId: user._id, revokedAt: null },
      { $set: { revokedAt: new Date() } },
    )
  }

  await auditLogService.record({
    userId: actor.id,
    action: 'UPDATE',
    module: 'core',
    entityType: 'User',
    entityId: user._id,
    before,
    after: {
      name: user.name,
      email: user.email,
      phone: user.phone,
      roles: user.roles,
      isActive: user.isActive,
    },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return getUserById(user._id)
}

const deleteUser = async (id, actor, context = {}) => {
  if (id === actor.id)
    throw new ApiError(400, 'Anda tidak dapat menghapus akun Anda sendiri')

  const user = await User.findOne({ _id: id, isDeleted: false })
  if (!user)
    throw new ApiError(404, 'Pengguna tidak ditemukan')

  user.isDeleted = true
  user.isActive = false
  user.deletedAt = new Date()
  await user.save()

  await RefreshToken.updateMany(
    { userId: user._id, revokedAt: null },
    { $set: { revokedAt: new Date() } },
  )

  await auditLogService.record({
    userId: actor.id,
    action: 'DELETE',
    module: 'core',
    entityType: 'User',
    entityId: user._id,
    before: { name: user.name, email: user.email },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return { deleted: true }
}

module.exports = {
  listUsers,
  getUserById,
  createUser,
  updateUser,
  deleteUser,
}
