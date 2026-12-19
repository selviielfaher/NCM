const Quotation = require('./quotation.model')
const Lead = require('./lead.model')
const auditLogService = require('../core/auditLog.service')
const docNumberGenerator = require('../../utils/docNumberGenerator')
const { runInTransaction } = require('../../utils/transactionHelper')
const ApiError = require('../../utils/apiError')
const { hasPermission } = require('../../middlewares/rbac.middleware')
const { parseListQuery, buildMeta, escapeRegex } = require('../../utils/queryHelper')

const canReadAllQuotations = actor => hasPermission(actor.permissions, 'crm:quotation:read_all')

const buildOwnershipFilter = (actor, extra = {}) => {
  const filter = { isDeleted: false, ...extra }
  if (!canReadAllQuotations(actor))
    filter.ownerId = actor.id

  return filter
}

const calculateTotals = ({ items = [], discountAmount = 0, isTaxInclusive = false, taxPercent = 11 }) => {
  const computedItems = items.map(item => {
    const qty = Number(item.qty) || 1
    const unitPrice = Number(item.unitPrice) || 0
    const discountPercent = Number(item.discountPercent) || 0
    const gross = qty * unitPrice
    const lineTotal = Math.round(gross * (1 - discountPercent / 100))

    return {
      itemType: item.itemType || 'product',
      itemId: item.itemId || null,
      sku: item.sku || '',
      name: item.name,
      description: item.description || '',
      qty,
      unit: item.unit || 'unit',
      unitPrice,
      discountPercent,
      lineTotal,
    }
  })

  const subtotal = computedItems.reduce((sum, item) => sum + item.lineTotal, 0)
  const discount = Math.min(subtotal, Math.max(0, Number(discountAmount) || 0))
  const taxableBase = Math.max(0, subtotal - discount)
  const taxRate = Math.max(0, Number(taxPercent) || 0)

  let taxAmount = 0
  let grandTotal = taxableBase

  if (taxRate > 0) {
    if (isTaxInclusive) {
      grandTotal = taxableBase
      taxAmount = Math.round(grandTotal - grandTotal / (1 + taxRate / 100))
    } else {
      taxAmount = Math.round((taxableBase * taxRate) / 100)
      grandTotal = taxableBase + taxAmount
    }
  }

  return {
    items: computedItems,
    subtotal,
    discountAmount: discount,
    isTaxInclusive: Boolean(isTaxInclusive),
    taxPercent: taxRate,
    taxAmount,
    grandTotal,
  }
}

const startOfToday = () => {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  return d
}

const markExpiredIfNeeded = async () => {
  await Quotation.updateMany(
    {
      isDeleted: false,
      status: { $in: ['approved', 'sent'] },
      validUntil: { $lt: startOfToday() },
    },
    { $set: { status: 'expired' } },
  )
}

const listQuotations = async (query, actor) => {
  await markExpiredIfNeeded()

  const { page, limit, skip, search, sort } = parseListQuery(query, [
    'createdAt',
    'quotationNumber',
    'grandTotal',
    'validUntil',
  ])

  const filter = buildOwnershipFilter(actor)

  if (query.includeAllRevisions !== 'true')
    filter.isLatestRevision = true

  if (query.status)
    filter.status = query.status
  if (query.leadId)
    filter.leadId = query.leadId
  if (query.clientId)
    filter.clientId = query.clientId
  if (query.ownerId && canReadAllQuotations(actor))
    filter.ownerId = query.ownerId

  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i')
    filter.$or = [{ quotationNumber: regex }, { baseQuotationNumber: regex }]
  }

  const [items, total] = await Promise.all([
    Quotation.find(filter)
      .populate('clientId', 'code companyName')
      .populate('leadId', 'leadNumber title stage')
      .populate('ownerId', 'name email')
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    Quotation.countDocuments(filter),
  ])

  return {
    items,
    meta: buildMeta({ page, limit, total }),
  }
}

const getQuotationById = async (id, actor) => {
  await markExpiredIfNeeded()

  const quotation = await Quotation.findOne(buildOwnershipFilter(actor, { _id: id }))
    .populate('clientId', 'code companyName billingAddress siteAddress city phone email npwp contacts')
    .populate('leadId', 'leadNumber title stage')
    .populate('ownerId', 'name email phone')
    .populate('approval.reviewedBy', 'name email')
    .populate('items.itemId', 'sku')
    .lean()

  if (!quotation)
    throw new ApiError(404, 'Quotation tidak ditemukan')

  const revisions = await Quotation.find({
    baseQuotationNumber: quotation.baseQuotationNumber,
    isDeleted: false,
  })
    .sort({ revisionNumber: -1 })
    .select('quotationNumber revisionNumber revisionReason status grandTotal isLatestRevision createdAt')
    .lean()

  return {
    ...quotation,
    revisions,
  }
}

const createQuotation = async (payload, actor, context = {}) => {
  const leadFilter = { _id: payload.leadId, isDeleted: false }
  if (!hasPermission(actor.permissions, 'crm:lead:read_all'))
    leadFilter.ownerId = actor.id

  const lead = await Lead.findOne(leadFilter).lean()
  if (!lead)
    throw new ApiError(404, 'Lead tidak ditemukan atau tidak dapat diakses')

  const baseNumber = await docNumberGenerator.generate('QUO', 'crm')
  const totals = calculateTotals(payload)

  const created = await Quotation.create({
    quotationNumber: baseNumber,
    baseQuotationNumber: baseNumber,
    revisionNumber: 0,
    revisionReason: '',
    parentQuotationId: null,
    isLatestRevision: true,
    leadId: lead._id,
    clientId: payload.clientId || lead.clientId,
    ownerId: lead.ownerId || actor.id,
    issueDate: payload.issueDate ? new Date(payload.issueDate) : new Date(),
    validUntil: new Date(payload.validUntil),
    status: 'draft',
    ...totals,
    termsAndConditions: payload.termsAndConditions || '',
    subject: payload.subject || '',
    attentionTo: payload.attentionTo || '',
    projectLocation: payload.projectLocation || '',
    paymentTerms: payload.paymentTerms || '',
    documentCity: payload.documentCity || 'Cibinong',
    includeSolutionAttachment: Boolean(payload.includeSolutionAttachment),
    solutionAttachmentUrl: payload.solutionAttachmentUrl || null,
    solutionAttachmentName: payload.solutionAttachmentName || '',
  })

  await auditLogService.record({
    userId: actor.id,
    action: 'CREATE',
    module: 'crm',
    entityType: 'Quotation',
    entityId: created._id,
    after: { quotationNumber: created.quotationNumber, grandTotal: created.grandTotal },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return getQuotationById(created._id, actor)
}

const updateQuotation = async (id, payload, actor, context = {}) => {
  const quotation = await Quotation.findOne(buildOwnershipFilter(actor, { _id: id }))
  if (!quotation)
    throw new ApiError(404, 'Quotation tidak ditemukan')

  if (quotation.status !== 'draft')
    throw new ApiError(400, 'Quotation hanya dapat diedit selama berstatus draft. Buat revisi baru untuk mengubah penawaran.')

  const merged = {
    items: payload.items ?? quotation.items,
    discountAmount: payload.discountAmount ?? quotation.discountAmount,
    isTaxInclusive: payload.isTaxInclusive ?? quotation.isTaxInclusive,
    taxPercent: payload.taxPercent ?? quotation.taxPercent,
  }
  const totals = calculateTotals(merged)

  if (payload.issueDate)
    quotation.issueDate = new Date(payload.issueDate)
  if (payload.validUntil)
    quotation.validUntil = new Date(payload.validUntil)
  if (payload.termsAndConditions !== undefined)
    quotation.termsAndConditions = payload.termsAndConditions
  if (payload.subject !== undefined)
    quotation.subject = payload.subject
  if (payload.attentionTo !== undefined)
    quotation.attentionTo = payload.attentionTo
  if (payload.projectLocation !== undefined)
    quotation.projectLocation = payload.projectLocation
  if (payload.paymentTerms !== undefined)
    quotation.paymentTerms = payload.paymentTerms
  if (payload.documentCity !== undefined)
    quotation.documentCity = payload.documentCity || 'Cibinong'
  if (payload.includeSolutionAttachment !== undefined)
    quotation.includeSolutionAttachment = Boolean(payload.includeSolutionAttachment)
  if (payload.solutionAttachmentUrl !== undefined)
    quotation.solutionAttachmentUrl = payload.solutionAttachmentUrl || null
  if (payload.solutionAttachmentName !== undefined)
    quotation.solutionAttachmentName = payload.solutionAttachmentName || ''

  Object.assign(quotation, totals)
  await quotation.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'UPDATE',
    module: 'crm',
    entityType: 'Quotation',
    entityId: quotation._id,
    after: { quotationNumber: quotation.quotationNumber, grandTotal: quotation.grandTotal },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return getQuotationById(quotation._id, actor)
}

const submitQuotation = async (id, actor, context = {}) => {
  const quotation = await Quotation.findOne(buildOwnershipFilter(actor, { _id: id }))
  if (!quotation)
    throw new ApiError(404, 'Quotation tidak ditemukan')

  if (quotation.status !== 'draft')
    throw new ApiError(400, 'Hanya quotation berstatus draft yang dapat diajukan untuk approval')

  quotation.status = 'pending_approval'
  quotation.approval = {
    ...quotation.approval,
    requestedAt: new Date(),
  }
  await quotation.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'UPDATE',
    module: 'crm',
    entityType: 'Quotation',
    entityId: quotation._id,
    after: { status: 'pending_approval' },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return getQuotationById(quotation._id, actor)
}

const approveQuotation = async (id, { note = '' }, actor, context = {}) => {
  const quotation = await Quotation.findOne({ _id: id, isDeleted: false })
  if (!quotation)
    throw new ApiError(404, 'Quotation tidak ditemukan')

  if (quotation.status !== 'pending_approval')
    throw new ApiError(400, 'Hanya quotation berstatus pending_approval yang dapat disetujui')

  quotation.status = 'approved'
  quotation.approval = {
    requestedAt: quotation.approval?.requestedAt || new Date(),
    reviewedBy: actor.id,
    reviewedAt: new Date(),
    note: note || '',
  }
  await quotation.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'APPROVE',
    module: 'crm',
    entityType: 'Quotation',
    entityId: quotation._id,
    after: { status: 'approved', note },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return getQuotationById(quotation._id, actor)
}

const rejectQuotation = async (id, { note }, actor, context = {}) => {
  const quotation = await Quotation.findOne({ _id: id, isDeleted: false })
  if (!quotation)
    throw new ApiError(404, 'Quotation tidak ditemukan')

  if (quotation.status !== 'pending_approval')
    throw new ApiError(400, 'Hanya quotation berstatus pending_approval yang dapat ditolak')

  quotation.status = 'rejected'
  quotation.approval = {
    requestedAt: quotation.approval?.requestedAt || new Date(),
    reviewedBy: actor.id,
    reviewedAt: new Date(),
    note,
  }
  await quotation.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'APPROVE',
    module: 'crm',
    entityType: 'Quotation',
    entityId: quotation._id,
    after: { status: 'rejected', note },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return getQuotationById(quotation._id, actor)
}

const reviseQuotation = async (id, payload, actor, context = {}) => {
  const createdId = await runInTransaction(async session => {
    const queryOptions = session ? { session } : {}
    const source = await Quotation.findOne(buildOwnershipFilter(actor, { _id: id }), null, queryOptions)
    if (!source)
      throw new ApiError(404, 'Quotation tidak ditemukan')

    const revisableStatuses = ['rejected', 'sent', 'approved', 'expired']
    if (!revisableStatuses.includes(source.status))
      throw new ApiError(400, `Quotation dengan status "${source.status}" tidak dapat direvisi`)

    const latestSibling = await Quotation.findOne(
      { baseQuotationNumber: source.baseQuotationNumber, isDeleted: false },
      null,
      queryOptions,
    ).sort({ revisionNumber: -1 })

    const nextRev = (latestSibling ? latestSibling.revisionNumber : source.revisionNumber) + 1
    const newNumber = `${source.baseQuotationNumber}-R${nextRev}`

    source.isLatestRevision = false
    if (source.status !== 'accepted')
      source.status = 'superseded'
    await source.save(queryOptions)

    // Pastikan seluruh versi lama tidak berflag isLatestRevision
    await Quotation.updateMany(
      { baseQuotationNumber: source.baseQuotationNumber, _id: { $ne: source._id }, isDeleted: false },
      { $set: { isLatestRevision: false } },
      queryOptions,
    )

    const totals = calculateTotals({
      items: payload.items ?? source.items,
      discountAmount: payload.discountAmount ?? source.discountAmount,
      isTaxInclusive: payload.isTaxInclusive ?? source.isTaxInclusive,
      taxPercent: payload.taxPercent ?? source.taxPercent,
    })

    const [revised] = await Quotation.create(
      [
        {
          quotationNumber: newNumber,
          baseQuotationNumber: source.baseQuotationNumber,
          revisionNumber: nextRev,
          revisionReason: payload.revisionReason,
          parentQuotationId: source._id,
          isLatestRevision: true,
          leadId: source.leadId,
          clientId: source.clientId,
          ownerId: source.ownerId,
          issueDate: new Date(),
          validUntil: payload.validUntil ? new Date(payload.validUntil) : source.validUntil,
          status: 'draft',
          ...totals,
          termsAndConditions: payload.termsAndConditions ?? source.termsAndConditions,
          subject: payload.subject ?? source.subject,
          attentionTo: payload.attentionTo ?? source.attentionTo,
          projectLocation: payload.projectLocation ?? source.projectLocation,
          paymentTerms: payload.paymentTerms ?? source.paymentTerms,
          documentCity: payload.documentCity ?? source.documentCity ?? 'Cibinong',
          includeSolutionAttachment: payload.includeSolutionAttachment ?? source.includeSolutionAttachment ?? false,
          solutionAttachmentUrl: payload.solutionAttachmentUrl !== undefined
            ? (payload.solutionAttachmentUrl || null)
            : (source.solutionAttachmentUrl || null),
          solutionAttachmentName: payload.solutionAttachmentName !== undefined
            ? (payload.solutionAttachmentName || '')
            : (source.solutionAttachmentName || ''),
        },
      ],
      queryOptions,
    )

    return revised._id
  })

  await auditLogService.record({
    userId: actor.id,
    action: 'CREATE',
    module: 'crm',
    entityType: 'QuotationRevision',
    entityId: createdId,
    after: { parentQuotationId: id, revisionReason: payload.revisionReason },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return getQuotationById(createdId, actor)
}

const updateQuotationStatus = async (id, { status, clientPoNumber, clientPoUrl }, actor, context = {}) => {
  await markExpiredIfNeeded()

  const quotation = await Quotation.findOne(buildOwnershipFilter(actor, { _id: id }))
  if (!quotation)
    throw new ApiError(404, 'Quotation tidak ditemukan')

  if (quotation.status === 'expired')
    throw new ApiError(400, 'Quotation sudah kedaluwarsa (expired). Buat revisi baru terlebih dahulu.')

  if (status === 'sent') {
    if (quotation.status !== 'approved')
      throw new ApiError(400, 'Quotation wajib disetujui Director (approved) sebelum dikirim ke klien')
    quotation.status = 'sent'
    quotation.sentAt = new Date()
  } else if (status === 'accepted') {
    if (!['approved', 'sent'].includes(quotation.status))
      throw new ApiError(400, 'Hanya quotation berstatus approved atau sent yang dapat ditandai accepted')
    quotation.status = 'accepted'
    quotation.acceptedAt = new Date()
    if (clientPoNumber !== undefined)
      quotation.clientPoNumber = clientPoNumber || ''
    if (clientPoUrl !== undefined)
      quotation.clientPoUrl = clientPoUrl || null
  }

  await quotation.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'UPDATE',
    module: 'crm',
    entityType: 'Quotation',
    entityId: quotation._id,
    after: {
      status: quotation.status,
      clientPoNumber: quotation.clientPoNumber,
      clientPoUrl: quotation.clientPoUrl,
    },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return getQuotationById(quotation._id, actor)
}

const getQuotationForPdf = async (id, actor) => {
  const quotation = await getQuotationById(id, actor)
  const exportableStatuses = ['approved', 'sent', 'accepted']
  if (!exportableStatuses.includes(quotation.status))
    throw new ApiError(400, 'Export PDF resmi hanya diizinkan untuk quotation berstatus approved, sent, atau accepted')

  return quotation
}

module.exports = {
  listQuotations,
  getQuotationById,
  createQuotation,
  updateQuotation,
  submitQuotation,
  approveQuotation,
  rejectQuotation,
  reviseQuotation,
  updateQuotationStatus,
  getQuotationForPdf,
}
