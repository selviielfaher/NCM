const Supplier = require('./supplier.model')
const auditLogService = require('../core/auditLog.service')
const docNumberGenerator = require('../../utils/docNumberGenerator')
const ApiError = require('../../utils/apiError')
const { parseListQuery, buildMeta, escapeRegex } = require('../../utils/queryHelper')

const listSuppliers = async query => {
  const { page, limit, skip, search, sort } = parseListQuery(query, ['createdAt', 'code', 'name'])
  const filter = { isDeleted: false }
  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i')
    filter.$or = [{ code: regex }, { name: regex }, { contactPerson: regex }]
  }

  const [items, total] = await Promise.all([
    Supplier.find(filter).sort(sort).skip(skip).limit(limit).lean(),
    Supplier.countDocuments(filter),
  ])

  return { items, meta: buildMeta({ page, limit, total }) }
}

const createSupplier = async (payload, actor, context = {}) => {
  const code = await docNumberGenerator.generate('SUP', 'inventory', { includeMonth: false })
  const created = await Supplier.create({ ...payload, code })

  await auditLogService.record({
    userId: actor.id,
    action: 'CREATE',
    module: 'inventory',
    entityType: 'Supplier',
    entityId: created._id,
    after: { code: created.code, name: created.name },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return created.toObject()
}

const updateSupplier = async (id, payload, actor, context = {}) => {
  const supplier = await Supplier.findOne({ _id: id, isDeleted: false })
  if (!supplier)
    throw new ApiError(404, 'Supplier tidak ditemukan')

  const fields = ['name', 'contactPerson', 'phone', 'email', 'address', 'npwp', 'paymentTermsDays']
  for (const field of fields) {
    if (payload[field] !== undefined)
      supplier[field] = payload[field]
  }
  await supplier.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'UPDATE',
    module: 'inventory',
    entityType: 'Supplier',
    entityId: supplier._id,
    after: { code: supplier.code, name: supplier.name },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return supplier.toObject()
}

module.exports = {
  listSuppliers,
  createSupplier,
  updateSupplier,
}
