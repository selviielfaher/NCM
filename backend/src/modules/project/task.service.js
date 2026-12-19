const Task = require('./task.model')
const { assertProjectAccessible } = require('./project.service')
const auditLogService = require('../core/auditLog.service')
const ApiError = require('../../utils/apiError')
const { hasPermission } = require('../../middlewares/rbac.middleware')
const { parseListQuery, buildMeta, escapeRegex } = require('../../utils/queryHelper')

const canReadAllTasks = actor => hasPermission(actor.permissions, 'project:task:read_all')

const buildTaskFilter = (actor, extra = {}) => {
  const filter = { isDeleted: false, ...extra }
  if (!canReadAllTasks(actor))
    filter.assigneeId = actor.id
  return filter
}

const listTasks = async (query, actor) => {
  const { page, limit, skip, search, sort } = parseListQuery(query, [
    'createdAt',
    'dueDate',
    'priority',
    'title',
  ])

  const filter = buildTaskFilter(actor)
  if (query.projectId)
    filter.projectId = query.projectId
  if (query.milestoneId)
    filter.milestoneId = query.milestoneId
  if (query.status)
    filter.status = query.status
  if (query.priority)
    filter.priority = query.priority
  if (query.assigneeId && canReadAllTasks(actor))
    filter.assigneeId = query.assigneeId
  if (search)
    filter.title = new RegExp(escapeRegex(search), 'i')

  const [items, total] = await Promise.all([
    Task.find(filter)
      .populate('projectId', 'projectNumber name')
      .populate('assigneeId', 'name email')
      .populate('subconSupplierId', 'code name contactName phone')
      .populate('milestoneId', 'title')
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    Task.countDocuments(filter),
  ])

  return {
    items,
    meta: buildMeta({ page, limit, total }),
  }
}

const createTask = async (payload, actor, context = {}) => {
  await assertProjectAccessible(payload.projectId, actor)

  const created = await Task.create({
    projectId: payload.projectId,
    milestoneId: payload.milestoneId || null,
    title: payload.title,
    description: payload.description || '',
    assigneeId: payload.assigneeId,
    executorType: payload.executorType || 'internal',
    subconSupplierId: payload.executorType === 'subcon' ? (payload.subconSupplierId || null) : null,
    subconSpkNumber: payload.executorType === 'subcon' ? (payload.subconSpkNumber || '') : '',
    priority: payload.priority || 'medium',
    status: payload.status || 'todo',
    dueDate: payload.dueDate || null,
    checklists: payload.checklists || [],
    attachments: payload.attachments || [],
    createdBy: actor.id,
  })

  await auditLogService.record({
    userId: actor.id,
    action: 'CREATE',
    module: 'project',
    entityType: 'Task',
    entityId: created._id,
    after: { title: created.title, assigneeId: created.assigneeId },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return Task.findById(created._id)
    .populate('projectId', 'projectNumber name')
    .populate('assigneeId', 'name email')
    .populate('subconSupplierId', 'code name contactName phone')
    .lean()
}

const updateTask = async (id, payload, actor, context = {}) => {
  const task = await Task.findOne(buildTaskFilter(actor, { _id: id }))
  if (!task)
    throw new ApiError(404, 'Task tidak ditemukan atau Anda tidak memiliki akses')

  const fields = ['milestoneId', 'title', 'description', 'executorType', 'subconSupplierId', 'subconSpkNumber', 'priority', 'status', 'dueDate', 'checklists', 'attachments']
  for (const field of fields) {
    if (payload[field] !== undefined)
      task[field] = payload[field] === '' ? null : payload[field]
  }
  if (task.executorType === 'internal') {
    task.subconSupplierId = null
    task.subconSpkNumber = ''
  }
  if (payload.assigneeId && canReadAllTasks(actor))
    task.assigneeId = payload.assigneeId

  await task.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'UPDATE',
    module: 'project',
    entityType: 'Task',
    entityId: task._id,
    after: { title: task.title, status: task.status },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return Task.findById(task._id)
    .populate('projectId', 'projectNumber name')
    .populate('assigneeId', 'name email')
    .populate('subconSupplierId', 'code name contactName phone')
    .lean()
}

const updateTaskStatus = async (id, { status }, actor, context = {}) => {
  const task = await Task.findOne(buildTaskFilter(actor, { _id: id }))
  if (!task)
    throw new ApiError(404, 'Task tidak ditemukan atau Anda tidak memiliki akses')

  const before = task.status
  task.status = status
  await task.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'UPDATE',
    module: 'project',
    entityType: 'Task',
    entityId: task._id,
    before: { status: before },
    after: { status },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return Task.findById(task._id)
    .populate('projectId', 'projectNumber name')
    .populate('assigneeId', 'name email')
    .populate('subconSupplierId', 'code name contactName phone')
    .lean()
}

const deleteTask = async (id, actor, context = {}) => {
  const task = await Task.findOne(buildTaskFilter(actor, { _id: id }))
  if (!task)
    throw new ApiError(404, 'Task tidak ditemukan')

  task.isDeleted = true
  task.deletedAt = new Date()
  await task.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'DELETE',
    module: 'project',
    entityType: 'Task',
    entityId: task._id,
    before: { title: task.title },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return { deleted: true }
}

module.exports = {
  listTasks,
  createTask,
  updateTask,
  updateTaskStatus,
  deleteTask,
}
