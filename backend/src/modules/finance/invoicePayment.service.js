const Invoice = require('./invoice.model')
const Payment = require('./payment.model')
const VendorBill = require('./vendorBill.model')
const Milestone = require('../project/milestone.model')
const coaJournalService = require('./coaJournal.service')
const auditLogService = require('../core/auditLog.service')
const docNumberGenerator = require('../../utils/docNumberGenerator')
const { runInTransaction } = require('../../utils/transactionHelper')
const ApiError = require('../../utils/apiError')
const { parseListQuery, buildMeta, escapeRegex } = require('../../utils/queryHelper')

const computeInvoiceTotals = ({ items = [], discountAmount = 0, taxPercent = 11, pph23Percent = 0 }) => {
  const computedItems = items.map(i => {
    const qty = Number(i.qty) || 1
    const unitPrice = Number(i.unitPrice) || 0
    return {
      description: i.description,
      qty,
      unitPrice,
      lineTotal: Math.round(qty * unitPrice),
    }
  })

  const subtotal = computedItems.reduce((s, i) => s + i.lineTotal, 0)
  const discount = Math.min(subtotal, Math.max(0, Number(discountAmount) || 0))
  const dpp = Math.max(0, subtotal - discount)
  const taxAmount = Math.round((dpp * (Number(taxPercent) || 0)) / 100)
  const pph23Amount = Math.round((dpp * (Number(pph23Percent) || 0)) / 100)
  const grandTotal = Math.max(0, dpp + taxAmount - pph23Amount)

  return { items: computedItems, subtotal, discountAmount: discount, taxPercent, taxAmount, pph23Percent, pph23Amount, grandTotal }
}

const listInvoices = async query => {
  const { page, limit, skip, search, sort } = parseListQuery(query, ['createdAt', 'issueDate', 'dueDate', 'grandTotal'])
  const filter = { isDeleted: false }
  if (query.status)
    filter.status = query.status
  if (query.clientId)
    filter.clientId = query.clientId
  if (query.projectId)
    filter.projectId = query.projectId
  if (search)
    filter.invoiceNumber = new RegExp(escapeRegex(search), 'i')

  const [items, total] = await Promise.all([
    Invoice.find(filter)
      .populate('clientId', 'code companyName')
      .populate('projectId', 'projectNumber name')
      .populate('milestoneId', 'title')
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    Invoice.countDocuments(filter),
  ])

  return { items, meta: buildMeta({ page, limit, total }) }
}

const getInvoiceById = async id => {
  const inv = await Invoice.findOne({ _id: id, isDeleted: false })
    .populate('clientId', 'code companyName billingAddress city phone email picName picPhone picEmail npwp')
    .populate('projectId', 'projectNumber name clientPoNumber contractValue')
    .populate('milestoneId', 'title')
    .populate('createdBy', 'name')
    .populate('createdBy', 'name')
    .lean()
  if (!inv)
    throw new ApiError(404, 'Invoice tidak ditemukan')

  const payments = await Payment.find({ invoiceId: inv._id })
    .populate('bankAccountId', 'code name')
    .sort({ paymentDate: -1 })
    .lean()

  return { ...inv, payments }
}

const createInvoice = async (payload, actor, context = {}) => {
  const invoiceNumber = await docNumberGenerator.generate('INV', 'finance')
  const totals = computeInvoiceTotals(payload)

  const created = await Invoice.create({
    invoiceNumber,
    clientId: payload.clientId,
    projectId: payload.projectId || null,
    milestoneId: payload.milestoneId || null,
    issueDate: payload.issueDate ? new Date(payload.issueDate) : new Date(),
    dueDate: new Date(payload.dueDate),
    ...totals,
    status: 'draft',
    notes: payload.notes || '',
    createdBy: actor.id,
  })

  if (payload.milestoneId) {
    await Milestone.updateOne(
      { _id: payload.milestoneId, isDeleted: false },
      { $set: { invoiceId: created._id } },
    )
  }

  await auditLogService.record({
    userId: actor.id,
    action: 'CREATE',
    module: 'finance',
    entityType: 'Invoice',
    entityId: created._id,
    after: { invoiceNumber: created.invoiceNumber, grandTotal: created.grandTotal },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return getInvoiceById(created._id)
}

const updateInvoice = async (id, payload, actor, context = {}) => {
  const updatedId = await runInTransaction(async session => {
    const opts = session ? { session } : {}
    const inv = await Invoice.findOne({ _id: id, isDeleted: false }, null, opts)
    if (!inv)
      throw new ApiError(404, 'Invoice tidak ditemukan')

    const prevStatus = inv.status

    // Void invoice -> buat jurnal pembalik (reversal entry) jika sudah sempat di-post
    if (payload.status === 'void') {
      if (inv.paidAmount > 0)
        throw new ApiError(400, 'Invoice yang sudah menerima pembayaran tidak dapat di-void langsung')
      inv.status = 'void'
      await inv.save(opts)

      if (prevStatus !== 'draft') {
        await coaJournalService.createReversalForReference({
          referenceType: 'invoice',
          referenceId: inv._id,
          description: `Void Invoice ${inv.invoiceNumber}`,
          createdBy: actor.id,
          session,
        })
      }
      return inv._id
    }

    if (prevStatus !== 'draft' && (payload.items || payload.discountAmount !== undefined))
      throw new ApiError(400, 'Nominal invoice hanya dapat diedit selama masih berstatus draft')

    if (payload.dueDate)
      inv.dueDate = new Date(payload.dueDate)
    if (payload.notes !== undefined)
      inv.notes = payload.notes

    if (payload.items || payload.discountAmount !== undefined || payload.taxPercent !== undefined || payload.pph23Percent !== undefined) {
      const totals = computeInvoiceTotals({
        items: payload.items ?? inv.items,
        discountAmount: payload.discountAmount ?? inv.discountAmount,
        taxPercent: payload.taxPercent ?? inv.taxPercent,
        pph23Percent: payload.pph23Percent ?? inv.pph23Percent,
      })
      Object.assign(inv, totals)
    }

    // Terbitkan Invoice (draft -> sent): Auto-posting Jurnal AR
    if (payload.status === 'sent' && prevStatus === 'draft') {
      inv.status = 'sent'
      const [arAcc, revAcc, ppnOutAcc, pph23PrepaidAcc] = await Promise.all([
        coaJournalService.getAccountByCode('1102', session),
        coaJournalService.getAccountByCode('4101', session),
        coaJournalService.getAccountByCode('2102', session),
        coaJournalService.getAccountByCode('1104', session),
      ])

      const dpp = Math.max(0, inv.subtotal - inv.discountAmount)
      const lines = [
        { accountId: arAcc._id, debit: inv.grandTotal, credit: 0, memo: `AR ${inv.invoiceNumber}` },
        { accountId: revAcc._id, debit: 0, credit: dpp, memo: `Pendapatan ${inv.invoiceNumber}` },
      ]
      if (inv.pph23Amount > 0)
        lines.push({ accountId: pph23PrepaidAcc._id, debit: inv.pph23Amount, credit: 0, memo: `PPh 23 ${inv.invoiceNumber}` })
      if (inv.taxAmount > 0)
        lines.push({ accountId: ppnOutAcc._id, debit: 0, credit: inv.taxAmount, memo: `PPN Keluaran ${inv.invoiceNumber}` })

      await coaJournalService.postJournalEntry({
        entryDate: inv.issueDate,
        referenceType: 'invoice',
        referenceId: inv._id,
        projectId: inv.projectId,
        description: `Penerbitan Invoice ${inv.invoiceNumber}`,
        lines,
        createdBy: actor.id,
        session,
      })
    }

    await inv.save(opts)
    return inv._id
  })

  await auditLogService.record({
    userId: actor.id,
    action: 'UPDATE',
    module: 'finance',
    entityType: 'Invoice',
    entityId: updatedId,
    after: { status: payload.status },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return getInvoiceById(updatedId)
}

/**
 * Catat Pembayaran AR (klien) atau AP (supplier/subkon) + Anti-Overpayment + Auto Jurnal
 */
const recordPayment = async (payload, actor, context = {}) => {
  const paymentId = await runInTransaction(async session => {
    const opts = session ? { session } : {}
    const paymentNumber = await docNumberGenerator.generate('PAY', 'finance', { session })

    if (payload.paymentDirection === 'in_ar') {
      if (!payload.invoiceId)
        throw new ApiError(400, 'invoiceId wajib diisi untuk pembayaran AR')

      const inv = await Invoice.findOne({ _id: payload.invoiceId, isDeleted: false }, null, opts)
      if (!inv)
        throw new ApiError(404, 'Invoice tidak ditemukan')
      if (['draft', 'void', 'paid'].includes(inv.status))
        throw new ApiError(400, `Invoice berstatus "${inv.status}" tidak dapat menerima pembayaran`)

      const remaining = inv.grandTotal - inv.paidAmount
      if (payload.amount > remaining)
        throw new ApiError(400, `Overpayment ditolak: sisa tagihan hanya ${remaining}`)

      inv.paidAmount += payload.amount
      inv.status = inv.paidAmount >= inv.grandTotal ? 'paid' : 'partially_paid'
      await inv.save(opts)

      const [created] = await Payment.create(
        [{ ...payload, paymentNumber, createdBy: actor.id }],
        opts,
      )

      const arAcc = await coaJournalService.getAccountByCode('1102', session)
      await coaJournalService.postJournalEntry({
        entryDate: payload.paymentDate || new Date(),
        referenceType: 'payment_ar',
        referenceId: created._id,
        projectId: inv.projectId,
        description: `Pembayaran AR ${paymentNumber} untuk ${inv.invoiceNumber}`,
        lines: [
          { accountId: payload.bankAccountId, debit: payload.amount, credit: 0, memo: paymentNumber },
          { accountId: arAcc._id, debit: 0, credit: payload.amount, memo: inv.invoiceNumber },
        ],
        createdBy: actor.id,
        session,
      })

      return created._id
    }

    // out_ap
    if (!payload.vendorBillId)
      throw new ApiError(400, 'vendorBillId wajib diisi untuk pembayaran AP')

    const bill = await VendorBill.findOne({ _id: payload.vendorBillId, isDeleted: false }, null, opts)
    if (!bill)
      throw new ApiError(404, 'Vendor Bill tidak ditemukan')
    if (['draft', 'void', 'paid'].includes(bill.status))
      throw new ApiError(400, `Vendor Bill berstatus "${bill.status}" tidak dapat dibayar`)

    const remaining = bill.grandTotal - bill.paidAmount
    if (payload.amount > remaining)
      throw new ApiError(400, `Overpayment ditolak: sisa hutang hanya ${remaining}`)

    bill.paidAmount += payload.amount
    bill.status = bill.paidAmount >= bill.grandTotal ? 'paid' : 'partially_paid'
    await bill.save(opts)

    const [created] = await Payment.create(
      [{ ...payload, paymentNumber, createdBy: actor.id }],
      opts,
    )

    const apAcc = await coaJournalService.getAccountByCode('2101', session)
    await coaJournalService.postJournalEntry({
      entryDate: payload.paymentDate || new Date(),
      referenceType: 'payment_ap',
      referenceId: created._id,
      projectId: bill.projectId,
      description: `Pembayaran AP ${paymentNumber} untuk ${bill.billNumber}`,
      lines: [
        { accountId: apAcc._id, debit: payload.amount, credit: 0, memo: bill.billNumber },
        { accountId: payload.bankAccountId, debit: 0, credit: payload.amount, memo: paymentNumber },
      ],
      createdBy: actor.id,
      session,
    })

    return created._id
  })

  await auditLogService.record({
    userId: actor.id,
    action: 'CREATE',
    module: 'finance',
    entityType: 'Payment',
    entityId: paymentId,
    after: { direction: payload.paymentDirection, amount: payload.amount },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return Payment.findById(paymentId).populate('bankAccountId', 'code name').lean()
}

module.exports = {
  listInvoices,
  getInvoiceById,
  createInvoice,
  updateInvoice,
  recordPayment,
}
