const Role = require('./role.model')
const User = require('./user.model')
const auditLogService = require('./auditLog.service')
const ApiError = require('../../utils/apiError')
const { parseListQuery, buildMeta, escapeRegex } = require('../../utils/queryHelper')

const listRoles = async query => {
  const { page, limit, skip, search, sort } = parseListQuery(query, ['createdAt', 'code', 'name'])

  const filter = { isDeleted: false }
  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i')
    filter.$or = [{ code: regex }, { name: regex }, { description: regex }]
  }

  const [items, total] = await Promise.all([
    Role.find(filter).sort(sort).skip(skip).limit(limit).lean(),
    Role.countDocuments(filter),
  ])

  // Hitung jumlah user aktif per role untuk tampilan manajemen role
  const roleIds = items.map(r => r._id)
  const counts = await User.aggregate([
    { $match: { isDeleted: false, roles: { $in: roleIds } } },
    { $unwind: '$roles' },
    { $match: { roles: { $in: roleIds } } },
    { $group: { _id: '$roles', count: { $sum: 1 } } },
  ])
  const countMap = new Map(counts.map(c => [c._id.toString(), c.count]))

  const enriched = items.map(item => ({
    ...item,
    userCount: countMap.get(item._id.toString()) || 0,
  }))

  return {
    items: enriched,
    meta: buildMeta({ page, limit, total }),
  }
}

const createRole = async (payload, actor, context = {}) => {
  const existing = await Role.findOne({ code: payload.code.toLowerCase(), isDeleted: false }).lean()
  if (existing)
    throw new ApiError(409, `Role dengan kode "${payload.code}" sudah terdaftar`)

  const role = await Role.create({
    code: payload.code.toLowerCase(),
    name: payload.name,
    description: payload.description || '',
    permissions: Array.from(new Set(payload.permissions || [])),
    isSystem: false,
  })

  await auditLogService.record({
    userId: actor.id,
    action: 'CREATE',
    module: 'core',
    entityType: 'Role',
    entityId: role._id,
    after: { code: role.code, name: role.name, permissions: role.permissions },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return role.toObject()
}

const updateRole = async (id, payload, actor, context = {}) => {
  const role = await Role.findOne({ _id: id, isDeleted: false })
  if (!role)
    throw new ApiError(404, 'Role tidak ditemukan')

  const before = { name: role.name, description: role.description, permissions: role.permissions }

  if (payload.name !== undefined)
    role.name = payload.name
  if (payload.description !== undefined)
    role.description = payload.description || ''
  if (payload.permissions !== undefined) {
    if (role.code === 'super_admin' && !payload.permissions.includes('*'))
      throw new ApiError(400, 'Role super_admin wajib memiliki wildcard permission (*)')
    role.permissions = Array.from(new Set(payload.permissions))
  }

  await role.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'UPDATE',
    module: 'core',
    entityType: 'Role',
    entityId: role._id,
    before,
    after: { name: role.name, description: role.description, permissions: role.permissions },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return role.toObject()
}

const deleteRole = async (id, actor, context = {}) => {
  const role = await Role.findOne({ _id: id, isDeleted: false })
  if (!role)
    throw new ApiError(404, 'Role tidak ditemukan')

  if (role.isSystem)
    throw new ApiError(400, 'Role sistem bawaan tidak dapat dihapus')

  const assignedCount = await User.countDocuments({ roles: role._id, isDeleted: false })
  if (assignedCount > 0)
    throw new ApiError(400, `Role masih digunakan oleh ${assignedCount} pengguna aktif`)

  role.isDeleted = true
  role.deletedAt = new Date()
  await role.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'DELETE',
    module: 'core',
    entityType: 'Role',
    entityId: role._id,
    before: { code: role.code, name: role.name },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return { deleted: true }
}

module.exports = {
  listRoles,
  createRole,
  updateRole,
  deleteRole,
}
