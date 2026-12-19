const PurchaseOrder = require('./purchaseOrder.model')
const auditLogService = require('../core/auditLog.service')
const docNumberGenerator = require('../../utils/docNumberGenerator')
const ApiError = require('../../utils/apiError')
const { hasPermission } = require('../../middlewares/rbac.middleware')
const { parseListQuery, buildMeta, escapeRegex } = require('../../utils/queryHelper')

const canReadCost = actor => hasPermission(actor.permissions, 'inventory:cost:read')

const sanitizePo = (doc, includeCost) => {
  if (!doc)
    return null
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc }
  if (!includeCost) {
    delete obj.subtotal
    delete obj.taxAmount
    delete obj.grandTotal
    obj.items = (obj.items || []).map(item => {
      const clean = { ...item }
      delete clean.unitCost
      delete clean.lineTotal
      return clean
    })
  }
  return obj
}

const computePoTotals = (items = [], taxPercent = 11) => {
  const computedItems = items.map(i => {
    const qtyOrdered = Number(i.qtyOrdered) || 1
    const unitCost = Number(i.unitCost) || 0
    return {
      itemId: i.itemId,
      qtyOrdered,
      qtyReceived: i.qtyReceived || 0,
      unitCost,
      lineTotal: Math.round(qtyOrdered * unitCost),
    }
  })

  const subtotal = computedItems.reduce((s, i) => s + i.lineTotal, 0)
  const taxRate = Math.max(0, Number(taxPercent) || 0)
  const taxAmount = Math.round((subtotal * taxRate) / 100)
  const grandTotal = subtotal + taxAmount

  return { items: computedItems, subtotal, taxPercent: taxRate, taxAmount, grandTotal }
}

const listPurchaseOrders = async (query, actor) => {
  const { page, limit, skip, search, sort } = parseListQuery(query, ['createdAt', 'poNumber', 'orderDate', 'grandTotal'])
  const filter = { isDeleted: false }

  if (query.status)
    filter.status = query.status
  if (query.supplierId)
    filter.supplierId = query.supplierId
  if (search)
    filter.poNumber = new RegExp(escapeRegex(search), 'i')

  const [rawItems, total] = await Promise.all([
    PurchaseOrder.find(filter)
      .populate('supplierId', 'code name')
      .populate('warehouseId', 'code name')
      .populate('createdBy', 'name email')
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    PurchaseOrder.countDocuments(filter),
  ])

  const includeCost = canReadCost(actor)
  return {
    items: rawItems.map(po => sanitizePo(po, includeCost)),
    meta: buildMeta({ page, limit, total }),
  }
}

const getPurchaseOrderById = async (id, actor) => {
  const po = await PurchaseOrder.findOne({ _id: id, isDeleted: false })
    .populate('supplierId', 'code name contactPerson phone email address npwp paymentTermsDays')
    .populate('warehouseId', 'code name address')
    .populate('items.itemId', 'sku name unit itemType')
    .populate('createdBy', 'name email')
    .populate('approval.reviewedBy', 'name email')
    .lean()

  if (!po)
    throw new ApiError(404, 'Purchase Order tidak ditemukan')

  return sanitizePo(po, canReadCost(actor))
}

const createPurchaseOrder = async (payload, actor, context = {}) => {
  const poNumber = await docNumberGenerator.generate('PO', 'inventory')
  const totals = computePoTotals(payload.items, payload.taxPercent)

  const created = await PurchaseOrder.create({
    poNumber,
    supplierId: payload.supplierId,
    warehouseId: payload.warehouseId,
    orderDate: payload.orderDate ? new Date(payload.orderDate) : new Date(),
    expectedDate: payload.expectedDate || null,
    status: 'draft',
    ...totals,
    notes: payload.notes || '',
    createdBy: actor.id,
  })

  await auditLogService.record({
    userId: actor.id,
    action: 'CREATE',
    module: 'inventory',
    entityType: 'PurchaseOrder',
    entityId: created._id,
    after: { poNumber: created.poNumber, grandTotal: created.grandTotal },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return getPurchaseOrderById(created._id, actor)
}

const updatePurchaseOrder = async (id, payload, actor, context = {}) => {
  const po = await PurchaseOrder.findOne({ _id: id, isDeleted: false })
  if (!po)
    throw new ApiError(404, 'Purchase Order tidak ditemukan')

  if (!['draft', 'rejected'].includes(po.status))
    throw new ApiError(400, 'PO hanya dapat diedit selama berstatus draft atau rejected')

  if (payload.supplierId)
    po.supplierId = payload.supplierId
  if (payload.warehouseId)
    po.warehouseId = payload.warehouseId
  if (payload.orderDate)
    po.orderDate = new Date(payload.orderDate)
  if (payload.expectedDate !== undefined)
    po.expectedDate = payload.expectedDate || null
  if (payload.notes !== undefined)
    po.notes = payload.notes

  if (payload.items || payload.taxPercent !== undefined) {
    const totals = computePoTotals(payload.items || po.items, payload.taxPercent ?? po.taxPercent)
    Object.assign(po, totals)
  }

  if (po.status === 'rejected')
    po.status = 'draft'

  await po.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'UPDATE',
    module: 'inventory',
    entityType: 'PurchaseOrder',
    entityId: po._id,
    after: { poNumber: po.poNumber, grandTotal: po.grandTotal },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return getPurchaseOrderById(po._id, actor)
}

const submitPurchaseOrder = async (id, actor, context = {}) => {
  const po = await PurchaseOrder.findOne({ _id: id, isDeleted: false })
  if (!po)
    throw new ApiError(404, 'Purchase Order tidak ditemukan')

  if (!['draft', 'rejected'].includes(po.status))
    throw new ApiError(400, 'Hanya PO berstatus draft atau rejected yang dapat diajukan')

  po.status = 'pending_approval'
  po.approval = { ...po.approval, requestedAt: new Date() }
  await po.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'UPDATE',
    module: 'inventory',
    entityType: 'PurchaseOrder',
    entityId: po._id,
    after: { status: 'pending_approval' },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return getPurchaseOrderById(po._id, actor)
}

const approvePurchaseOrder = async (id, { note = '' }, actor, context = {}) => {
  const po = await PurchaseOrder.findOne({ _id: id, isDeleted: false })
  if (!po)
    throw new ApiError(404, 'Purchase Order tidak ditemukan')

  if (po.status !== 'pending_approval')
    throw new ApiError(400, 'Hanya PO berstatus pending_approval yang dapat disetujui')

  po.status = 'approved'
  po.approval = {
    requestedAt: po.approval?.requestedAt || new Date(),
    reviewedBy: actor.id,
    reviewedAt: new Date(),
    note: note || '',
  }
  await po.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'APPROVE',
    module: 'inventory',
    entityType: 'PurchaseOrder',
    entityId: po._id,
    after: { status: 'approved', note },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return getPurchaseOrderById(po._id, actor)
}

const rejectPurchaseOrder = async (id, { note }, actor, context = {}) => {
  const po = await PurchaseOrder.findOne({ _id: id, isDeleted: false })
  if (!po)
    throw new ApiError(404, 'Purchase Order tidak ditemukan')

  if (po.status !== 'pending_approval')
    throw new ApiError(400, 'Hanya PO berstatus pending_approval yang dapat ditolak')

  po.status = 'rejected'
  po.approval = {
    requestedAt: po.approval?.requestedAt || new Date(),
    reviewedBy: actor.id,
    reviewedAt: new Date(),
    note,
  }
  await po.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'APPROVE',
    module: 'inventory',
    entityType: 'PurchaseOrder',
    entityId: po._id,
    after: { status: 'rejected', note },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return getPurchaseOrderById(po._id, actor)
}

const getPurchaseOrderForPdf = async (id, actor) => {
  const po = await getPurchaseOrderById(id, actor)
  if (!['approved', 'partially_received', 'received'].includes(po.status))
    throw new ApiError(400, 'Export PDF PO hanya diizinkan setelah PO disetujui Director (approved)')

  return po
}

module.exports = {
  listPurchaseOrders,
  getPurchaseOrderById,
  createPurchaseOrder,
  updatePurchaseOrder,
  submitPurchaseOrder,
  approvePurchaseOrder,
  rejectPurchaseOrder,
  getPurchaseOrderForPdf,
}
