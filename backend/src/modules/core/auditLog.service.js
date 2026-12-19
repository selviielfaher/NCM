const AuditLog = require('./auditLog.model')
const { parseListQuery, buildMeta } = require('../../utils/queryHelper')
const logger = require('../../utils/logger')

const record = async ({
  userId = null,
  action,
  module: moduleName,
  entityType,
  entityId = null,
  before = null,
  after = null,
  ipAddress = '',
  userAgent = '',
}) => {
  try {
    return await AuditLog.create({
      userId,
      action,
      module: moduleName,
      entityType,
      entityId,
      before,
      after,
      ipAddress,
      userAgent,
    })
  } catch (err) {
    logger.error('Gagal menyimpan audit log:', err.message)
    return null
  }
}

const listAuditLogs = async query => {
  const { page, limit, skip, sort } = parseListQuery(query, ['createdAt', 'action', 'module'])

  const filter = {}
  if (query.module)
    filter.module = String(query.module).toLowerCase()
  if (query.action)
    filter.action = String(query.action).toUpperCase()
  if (query.userId)
    filter.userId = query.userId
  if (query.entityType)
    filter.entityType = query.entityType

  if (query.startDate || query.endDate) {
    filter.createdAt = {}
    if (query.startDate)
      filter.createdAt.$gte = new Date(query.startDate)
    if (query.endDate) {
      const end = new Date(query.endDate)
      end.setHours(23, 59, 59, 999)
      filter.createdAt.$lte = end
    }
  }

  const [items, total] = await Promise.all([
    AuditLog.find(filter)
      .populate('userId', 'name email')
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    AuditLog.countDocuments(filter),
  ])

  return {
    items,
    meta: buildMeta({ page, limit, total }),
  }
}

module.exports = {
  record,
  listAuditLogs,
}
