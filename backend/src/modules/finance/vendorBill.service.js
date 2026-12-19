const VendorBill = require('./vendorBill.model')
const coaJournalService = require('./coaJournal.service')
const { assertProjectHasRab } = require('../project/projectRabGuard')
const auditLogService = require('../core/auditLog.service')
const docNumberGenerator = require('../../utils/docNumberGenerator')
const { runInTransaction } = require('../../utils/transactionHelper')
const ApiError = require('../../utils/apiError')
const { parseListQuery, buildMeta, escapeRegex } = require('../../utils/queryHelper')

const computeBillTotals = ({ items = [], taxPercent = 0, pph23Percent = 0 }) => {
  const computedItems = items.map(i => {
    const qty = Number(i.qty) || 1
    const unitCost = Number(i.unitCost) || 0
    return { description: i.description, qty, unitCost, lineTotal: Math.round(qty * unitCost) }
  })
  const subtotal = computedItems.reduce((s, i) => s + i.lineTotal, 0)
  const taxAmount = Math.round((subtotal * (Number(taxPercent) || 0)) / 100)
  const pph23Amount = Math.round((subtotal * (Number(pph23Percent) || 0)) / 100)
  const grandTotal = Math.max(0, subtotal + taxAmount - pph23Amount)

  return { items: computedItems, subtotal, taxPercent, taxAmount, pph23Percent, pph23Amount, grandTotal }
}

const listVendorBills = async query => {
  const { page, limit, skip, search, sort } = parseListQuery(query, ['createdAt', 'billDate', 'dueDate', 'grandTotal'])
  const filter = { isDeleted: false }
  if (query.billType)
    filter.billType = query.billType
  if (query.status)
    filter.status = query.status
  if (query.projectId)
    filter.projectId = query.projectId
  if (query.supplierId)
    filter.supplierId = query.supplierId
  if (search)
    filter.$or = [{ billNumber: new RegExp(escapeRegex(search), 'i') }, { subconSpkNumber: new RegExp(escapeRegex(search), 'i') }]

  const [items, total] = await Promise.all([
    VendorBill.find(filter)
      .populate('supplierId', 'code name')
      .populate('projectId', 'projectNumber name')
      .populate('purchaseOrderId', 'poNumber')
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    VendorBill.countDocuments(filter),
  ])

  return { items, meta: buildMeta({ page, limit, total }) }
}

const createVendorBill = async (payload, actor, context = {}) => {
  if (payload.billType === 'subcon_service') {
    if (!payload.projectId)
      throw new ApiError(400, 'projectId wajib diisi untuk Vendor Bill bertipe subcon_service')
    await assertProjectHasRab(payload.projectId, 'subcon')
  }

  const billNumber = await docNumberGenerator.generate('BILL', 'finance')
  const totals = computeBillTotals(payload)

  const created = await VendorBill.create({
    billNumber,
    billType: payload.billType,
    supplierId: payload.supplierId,
    projectId: payload.projectId || null,
    purchaseOrderId: payload.purchaseOrderId || null,
    supplierInvoiceNumber: payload.supplierInvoiceNumber || '',
    subconSpkNumber: payload.subconSpkNumber || '',
    billDate: payload.billDate ? new Date(payload.billDate) : new Date(),
    dueDate: new Date(payload.dueDate),
    ...totals,
    status: 'draft',
    attachmentUrl: payload.attachmentUrl || null,
    notes: payload.notes || '',
    createdBy: actor.id,
  })

  await auditLogService.record({
    userId: actor.id,
    action: 'CREATE',
    module: 'finance',
    entityType: 'VendorBill',
    entityId: created._id,
    after: { billNumber: created.billNumber, billType: created.billType, grandTotal: created.grandTotal },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return VendorBill.findById(created._id)
    .populate('supplierId', 'code name')
    .populate('projectId', 'projectNumber name')
    .lean()
}

const updateVendorBill = async (id, payload, actor, context = {}) => {
  const updatedId = await runInTransaction(async session => {
    const opts = session ? { session } : {}
    const bill = await VendorBill.findOne({ _id: id, isDeleted: false }, null, opts)
    if (!bill)
      throw new ApiError(404, 'Vendor Bill tidak ditemukan')

    const prevStatus = bill.status

    if (payload.status === 'void') {
      if (bill.paidAmount > 0)
        throw new ApiError(400, 'Vendor Bill yang sudah dibayar tidak dapat di-void')
      bill.status = 'void'
      await bill.save(opts)

      if (prevStatus !== 'draft') {
        await coaJournalService.createReversalForReference({
          referenceType: 'vendor_bill',
          referenceId: bill._id,
          description: `Void Vendor Bill ${bill.billNumber}`,
          createdBy: actor.id,
          session,
        })
      }
      return bill._id
    }

    if (payload.dueDate)
      bill.dueDate = new Date(payload.dueDate)
    if (payload.supplierInvoiceNumber !== undefined)
      bill.supplierInvoiceNumber = payload.supplierInvoiceNumber
    if (payload.subconSpkNumber !== undefined)
      bill.subconSpkNumber = payload.subconSpkNumber
    if (payload.attachmentUrl !== undefined)
      bill.attachmentUrl = payload.attachmentUrl || null
    if (payload.notes !== undefined)
      bill.notes = payload.notes

    if (prevStatus === 'draft' && (payload.items || payload.taxPercent !== undefined || payload.pph23Percent !== undefined)) {
      const totals = computeBillTotals({
        items: payload.items ?? bill.items,
        taxPercent: payload.taxPercent ?? bill.taxPercent,
        pph23Percent: payload.pph23Percent ?? bill.pph23Percent,
      })
      Object.assign(bill, totals)
    }

    // Approve Vendor Bill (draft -> approved) + Auto Jurnal AP
    if (payload.status === 'approved' && prevStatus === 'draft') {
      bill.status = 'approved'
      const [apAcc, ppnInAcc, pph23PayAcc, invAcc, subconAcc, genExpAcc] = await Promise.all([
        coaJournalService.getAccountByCode('2101', session),
        coaJournalService.getAccountByCode('1105', session),
        coaJournalService.getAccountByCode('2103', session),
        coaJournalService.getAccountByCode('1201', session),
        coaJournalService.getAccountByCode('5102', session),
        coaJournalService.getAccountByCode('6103', session),
      ])

      const debitMainAcc = bill.billType === 'subcon_service'
        ? subconAcc
        : bill.billType === 'po_goods'
          ? invAcc
          : genExpAcc

      const lines = [
        { accountId: debitMainAcc._id, debit: bill.subtotal, credit: 0, memo: bill.billNumber },
        { accountId: apAcc._id, debit: 0, credit: bill.grandTotal, memo: `AP ${bill.billNumber}` },
      ]
      if (bill.taxAmount > 0)
        lines.push({ accountId: ppnInAcc._id, debit: bill.taxAmount, credit: 0, memo: `PPN Masukan ${bill.billNumber}` })
      if (bill.pph23Amount > 0)
        lines.push({ accountId: pph23PayAcc._id, debit: 0, credit: bill.pph23Amount, memo: `Hutang PPh 23 ${bill.billNumber}` })

      await coaJournalService.postJournalEntry({
        entryDate: bill.billDate,
        referenceType: 'vendor_bill',
        referenceId: bill._id,
        projectId: bill.projectId,
        description: `Approval Vendor Bill ${bill.billNumber} (${bill.billType})`,
        lines,
        createdBy: actor.id,
        session,
      })
    }

    await bill.save(opts)
    return bill._id
  })

  await auditLogService.record({
    userId: actor.id,
    action: 'UPDATE',
    module: 'finance',
    entityType: 'VendorBill',
    entityId: updatedId,
    after: { status: payload.status },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return VendorBill.findById(updatedId)
    .populate('supplierId', 'code name')
    .populate('projectId', 'projectNumber name')
    .lean()
}

module.exports = {
  listVendorBills,
  createVendorBill,
  updateVendorBill,
}
