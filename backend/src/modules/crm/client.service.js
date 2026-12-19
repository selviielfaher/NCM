const Client = require('./client.model')
const auditLogService = require('../core/auditLog.service')
const docNumberGenerator = require('../../utils/docNumberGenerator')
const ApiError = require('../../utils/apiError')
const { hasPermission } = require('../../middlewares/rbac.middleware')
const { parseListQuery, buildMeta, escapeRegex } = require('../../utils/queryHelper')

const normalizeCompanyName = name => String(name || '').trim().toLowerCase().replace(/\s+/g, ' ')

const canReadAllClients = actor => hasPermission(actor.permissions, 'crm:client:read_all')

const buildOwnershipFilter = (actor, extra = {}) => {
  const filter = { isDeleted: false, ...extra }
  if (!canReadAllClients(actor))
    filter.ownerId = actor.id

  return filter
}

const checkDuplicateClient = async ({ companyName, npwp, excludeId = null, actorId }) => {
  const normalized = normalizeCompanyName(companyName)
  const orConditions = [{ normalizedCompanyName: normalized }]

  const cleanedNpwp = String(npwp || '').trim()
  if (cleanedNpwp)
    orConditions.push({ npwp: cleanedNpwp })

  const query = {
    isDeleted: false,
    $or: orConditions,
  }
  if (excludeId)
    query._id = { $ne: excludeId }

  const existing = await Client.findOne(query).select('_id ownerId').lean()
  if (existing) {
    if (existing.ownerId.toString() !== String(actorId))
      throw new ApiError(409, 'Klien sudah terdaftar di sistem oleh tim sales lain')

    throw new ApiError(409, 'Klien dengan nama perusahaan atau NPWP tersebut sudah terdaftar')
  }
}

const listClients = async (query, actor) => {
  const { page, limit, skip, search, sort } = parseListQuery(query, [
    'createdAt',
    'companyName',
    'code',
    'city',
  ])

  const filter = buildOwnershipFilter(actor)

  if (query.ownerId && canReadAllClients(actor))
    filter.ownerId = query.ownerId

  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i')
    filter.$or = [
      { companyName: regex },
      { code: regex },
      { city: regex },
      { industry: regex },
      { npwp: regex },
    ]
  }

  const [items, total] = await Promise.all([
    Client.find(filter)
      .populate('ownerId', 'name email')
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    Client.countDocuments(filter),
  ])

  return {
    items,
    meta: buildMeta({ page, limit, total }),
  }
}

const getClientById = async (id, actor) => {
  const client = await Client.findOne(buildOwnershipFilter(actor, { _id: id }))
    .populate('ownerId', 'name email')
    .lean()

  if (!client)
    throw new ApiError(404, 'Klien tidak ditemukan')

  return client
}

const createClient = async (payload, actor, context = {}) => {
  await checkDuplicateClient({
    companyName: payload.companyName,
    npwp: payload.npwp,
    actorId: actor.id,
  })

  const code = await docNumberGenerator.generate('CLT', 'crm', { includeMonth: false })
  const ownerId = canReadAllClients(actor) && payload.ownerId ? payload.ownerId : actor.id

  const created = await Client.create({
    ...payload,
    code,
    normalizedCompanyName: normalizeCompanyName(payload.companyName),
    ownerId,
  })

  await auditLogService.record({
    userId: actor.id,
    action: 'CREATE',
    module: 'crm',
    entityType: 'Client',
    entityId: created._id,
    after: { code: created.code, companyName: created.companyName },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return getClientById(created._id, actor)
}

const updateClient = async (id, payload, actor, context = {}) => {
  const client = await Client.findOne(buildOwnershipFilter(actor, { _id: id }))
  if (!client)
    throw new ApiError(404, 'Klien tidak ditemukan')

  if (payload.companyName !== undefined || payload.npwp !== undefined) {
    await checkDuplicateClient({
      companyName: payload.companyName ?? client.companyName,
      npwp: payload.npwp ?? client.npwp,
      excludeId: id,
      actorId: actor.id,
    })
  }

  const before = { companyName: client.companyName, npwp: client.npwp, city: client.city }

  const fields = [
    'companyName',
    'industry',
    'npwp',
    'billingAddress',
    'siteAddress',
    'city',
    'phone',
    'email',
    'contacts',
    'notes',
  ]
  for (const field of fields) {
    if (payload[field] !== undefined)
      client[field] = payload[field]
  }

  if (payload.companyName !== undefined)
    client.normalizedCompanyName = normalizeCompanyName(payload.companyName)

  if (payload.ownerId && canReadAllClients(actor))
    client.ownerId = payload.ownerId

  await client.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'UPDATE',
    module: 'crm',
    entityType: 'Client',
    entityId: client._id,
    before,
    after: { companyName: client.companyName, npwp: client.npwp, city: client.city },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return getClientById(client._id, actor)
}

const deleteClient = async (id, actor, context = {}) => {
  const client = await Client.findOne(buildOwnershipFilter(actor, { _id: id }))
  if (!client)
    throw new ApiError(404, 'Klien tidak ditemukan')

  client.isDeleted = true
  client.deletedAt = new Date()
  await client.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'DELETE',
    module: 'crm',
    entityType: 'Client',
    entityId: client._id,
    before: { code: client.code, companyName: client.companyName },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return { deleted: true }
}

module.exports = {
  listClients,
  getClientById,
  createClient,
  updateClient,
  deleteClient,
}
