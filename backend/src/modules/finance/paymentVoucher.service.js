const PaymentVoucher = require('./paymentVoucher.model')
const VendorBill = require('./vendorBill.model')
const Expense = require('./expense.model')
const CashAdvance = require('./cashAdvance.model')
const TaxPayment = require('./taxPayment.model')
const ChartOfAccount = require('./chartOfAccount.model')
const coaJournalService = require('./coaJournal.service')
const auditLogService = require('../core/auditLog.service')
const docNumberGenerator = require('../../utils/docNumberGenerator')
const { runInTransaction } = require('../../utils/transactionHelper')
const ApiError = require('../../utils/apiError')
const { parseListQuery, buildMeta } = require('../../utils/queryHelper')

const getPayablePool = async () => {
  const [bills, expenses, advances, taxes, activeVouchers] = await Promise.all([
    VendorBill.find({ isDeleted: false, status: { $in: ['approved', 'partially_paid', 'overdue'] } })
      .populate('supplierId', 'name')
      .select('billNumber supplierId grandTotal paidAmount dueDate')
      .sort({ dueDate: 1 })
      .limit(100)
      .lean(),
    Expense.find({ isDeleted: false, status: 'approved' })
      .populate('requesterId', 'name')
      .populate('expenseAccountId', 'code name')
      .select('expenseNumber requesterId expenseAccountId amount description expenseDate')
      .sort({ expenseDate: -1 })
      .limit(100)
      .lean(),
    CashAdvance.find({ isDeleted: false, status: 'approved' })
      .populate('requesterId', 'name')
      .select('advanceNumber requesterId approvedAmount requestedAmount purpose')
      .sort({ createdAt: -1 })
      .limit(100)
      .lean(),
    TaxPayment.find({ isDeleted: false, status: 'approved' })
      .select('taxNumber taxType taxPeriod netPayableAmount')
      .sort({ createdAt: -1 })
      .limit(100)
      .lean(),
    PaymentVoucher.find({ isDeleted: false, status: { $in: ['pending_approval', 'approved'] } })
      .select('items.sourceType items.sourceId')
      .lean(),
  ])

  const lockedKeys = new Set()
  for (const pv of activeVouchers) {
    for (const it of (pv.items || [])) {
      if (it.sourceId)
        lockedKeys.add(`${it.sourceType}:${String(it.sourceId)}`)
    }
  }

  const pool = []

  for (const b of bills) {
    if (lockedKeys.has(`vendor_bill:${String(b._id)}`)) continue
    const remaining = Math.max(0, Number(b.grandTotal || 0) - Number(b.paidAmount || 0))
    if (remaining <= 0) continue
    pool.push({
      sourceType: 'vendor_bill',
      sourceId: b._id,
      referenceNumber: b.billNumber,
      payeeHint: b.supplierId?.name || '',
      description: `Pembayaran ${b.billNumber} (${b.supplierId?.name || 'Vendor'})`,
      amount: remaining,
    })
  }

  for (const e of expenses) {
    if (lockedKeys.has(`expense:${String(e._id)}`)) continue
    pool.push({
      sourceType: 'expense',
      sourceId: e._id,
      referenceNumber: e.expenseNumber,
      accountId: e.expenseAccountId?._id || null,
      payeeHint: e.requesterId?.name || '',
      description: `Reimburse ${e.expenseNumber}: ${e.description}`,
      amount: Number(e.amount || 0),
    })
  }

  for (const ca of advances) {
    if (lockedKeys.has(`cash_advance:${String(ca._id)}`)) continue
    const amt = Number(ca.approvedAmount || ca.requestedAmount || 0)
    pool.push({
      sourceType: 'cash_advance',
      sourceId: ca._id,
      referenceNumber: ca.advanceNumber,
      payeeHint: ca.requesterId?.name || '',
      description: `Pencairan Kasbon ${ca.advanceNumber}: ${ca.purpose}`,
      amount: amt,
    })
  }

  for (const t of taxes) {
    if (lockedKeys.has(`tax_payment:${String(t._id)}`)) continue
    pool.push({
      sourceType: 'tax_payment',
      sourceId: t._id,
      referenceNumber: t.taxNumber,
      payeeHint: 'Kas Negara (DJP)',
      description: `Setor Pajak ${t.taxNumber} (${String(t.taxType).toUpperCase()} ${t.taxPeriod})`,
      amount: Number(t.netPayableAmount || 0),
    })
  }

  return pool
}

const listVouchers = async (query = {}) => {
  const { page, limit, skip, sort } = parseListQuery(query, ['createdAt', 'voucherDate', 'totalAmount'])
  const filter = { isDeleted: false }
  if (query.status)
    filter.status = query.status

  const [items, total, pendingCount, approvedCount, paidAgg] = await Promise.all([
    PaymentVoucher.find(filter)
      .populate('bankAccountId', 'code name')
      .populate('preparedBy', 'name')
      .populate('approvedBy', 'name')
      .populate('paidBy', 'name')
      .populate('journalEntryId', 'journalNumber')
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    PaymentVoucher.countDocuments(filter),
    PaymentVoucher.countDocuments({ isDeleted: false, status: 'pending_approval' }),
    PaymentVoucher.countDocuments({ isDeleted: false, status: 'approved' }),
    PaymentVoucher.aggregate([
      { $match: { isDeleted: false, status: 'paid' } },
      { $group: { _id: null, totalPaid: { $sum: '$totalAmount' }, count: { $sum: 1 } } },
    ]),
  ])

  return {
    summary: {
      pendingCount,
      approvedCount,
      paidCount: paidAgg[0]?.count || 0,
      totalPaidAmount: paidAgg[0]?.totalPaid || 0,
    },
    items,
    meta: buildMeta({ page, limit, total }),
  }
}

const getVoucherById = async id => {
  const doc = await PaymentVoucher.findOne({ _id: id, isDeleted: false })
    .populate('bankAccountId', 'code name')
    .populate('preparedBy', 'name')
    .populate('approvedBy', 'name')
    .populate('paidBy', 'name')
    .populate('journalEntryId', 'journalNumber')
    .lean()
  if (!doc)
    throw new ApiError(404, 'Payment Voucher tidak ditemukan')
  return doc
}

const createVoucher = async (payload, actor, context = {}) => {
  const items = Array.isArray(payload.items) ? payload.items : []
  if (!items.length)
    throw new ApiError(400, 'Payment Voucher minimal harus memiliki 1 baris kebutuhan')

  const totalAmount = items.reduce((s, it) => s + Number(it.amount || 0), 0)
  if (totalAmount <= 0)
    throw new ApiError(400, 'Total nominal Payment Voucher harus lebih dari 0')

  const sourceIds = items.map(it => it.sourceId).filter(Boolean)
  if (sourceIds.length) {
    const conflict = await PaymentVoucher.findOne({
      isDeleted: false,
      status: { $in: ['pending_approval', 'approved'] },
      'items.sourceId': { $in: sourceIds },
    }).select('voucherNumber').lean()
    if (conflict)
      throw new ApiError(409, `Salah satu item sudah masuk ke Payment Voucher ${conflict.voucherNumber}`)
  }

  const voucherNumber = await docNumberGenerator.generate('PV', 'finance')
  const created = await PaymentVoucher.create({
    voucherNumber,
    voucherDate: payload.voucherDate ? new Date(payload.voucherDate) : new Date(),
    payeeName: payload.payeeName,
    payeeBankInfo: payload.payeeBankInfo || '',
    paymentMethod: payload.paymentMethod || 'bank_transfer',
    bankAccountId: payload.bankAccountId || null,
    items,
    totalAmount,
    status: 'pending_approval',
    notes: payload.notes || '',
    preparedBy: actor.id,
  })

  await auditLogService.record({
    userId: actor.id,
    action: 'CREATE',
    module: 'finance',
    entityType: 'PaymentVoucher',
    entityId: created._id,
    after: { voucherNumber, payeeName: created.payeeName, totalAmount },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return getVoucherById(created._id)
}

const approveVoucher = async (id, actor, context = {}) => {
  const pv = await PaymentVoucher.findOne({ _id: id, isDeleted: false })
  if (!pv)
    throw new ApiError(404, 'Payment Voucher tidak ditemukan')
  if (pv.status !== 'pending_approval')
    throw new ApiError(400, 'Hanya Payment Voucher berstatus pending_approval yang dapat disetujui')

  pv.status = 'approved'
  pv.approvedBy = actor.id
  pv.approvedAt = new Date()
  await pv.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'APPROVE',
    module: 'finance',
    entityType: 'PaymentVoucher',
    entityId: pv._id,
    after: { status: 'approved' },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return getVoucherById(pv._id)
}

const rejectVoucher = async (id, { rejectionNote = '' }, actor, context = {}) => {
  const pv = await PaymentVoucher.findOne({ _id: id, isDeleted: false })
  if (!pv)
    throw new ApiError(404, 'Payment Voucher tidak ditemukan')
  if (pv.status !== 'pending_approval')
    throw new ApiError(400, 'Hanya Payment Voucher berstatus pending_approval yang dapat ditolak')

  pv.status = 'rejected'
  pv.rejectedBy = actor.id
  pv.rejectedAt = new Date()
  pv.rejectionNote = rejectionNote
  await pv.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'REJECT',
    module: 'finance',
    entityType: 'PaymentVoucher',
    entityId: pv._id,
    after: { status: 'rejected', rejectionNote },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return getVoucherById(pv._id)
}

const payVoucher = async (id, payload, actor, context = {}) => {
  const updatedId = await runInTransaction(async session => {
    const opts = session ? { session } : {}
    const pv = await PaymentVoucher.findOne({ _id: id, isDeleted: false }, null, opts)
    if (!pv)
      throw new ApiError(404, 'Payment Voucher tidak ditemukan')
    if (pv.status !== 'approved')
      throw new ApiError(400, 'Payment Voucher harus disetujui (approved) dan ditandatangani sebelum dibayarkan')

    const bankAcc = payload.bankAccountId
      ? await ChartOfAccount.findById(payload.bankAccountId, null, opts).lean()
      : pv.bankAccountId
        ? await ChartOfAccount.findById(pv.bankAccountId, null, opts).lean()
        : await coaJournalService.getAccountByCode('1101', session)

    if (!bankAcc)
      throw new ApiError(404, 'Akun Kas / Bank sumber pembayaran tidak ditemukan')

    const [apAcc, caAcc, defaultOpexAcc, ppnOutAcc, pph23Acc, pph21Acc] = await Promise.all([
      coaJournalService.getAccountByCode('2101', session),
      coaJournalService.getAccountByCode('1103', session),
      coaJournalService.getAccountByCode('6103', session),
      coaJournalService.getAccountByCode('2102', session),
      coaJournalService.getAccountByCode('2103', session),
      coaJournalService.getAccountByCode('2105', session),
    ])

    const paymentDate = payload.paymentDate ? new Date(payload.paymentDate) : new Date()
    const journalLines = []

    for (const item of pv.items) {
      let debitAccId = item.accountId || defaultOpexAcc._id

      if (item.sourceType === 'vendor_bill' && item.sourceId) {
        debitAccId = apAcc._id
        const bill = await VendorBill.findById(item.sourceId, null, opts)
        if (bill) {
          bill.paidAmount = Number(bill.paidAmount || 0) + Number(item.amount)
          bill.status = bill.paidAmount >= bill.grandTotal ? 'paid' : 'partially_paid'
          await bill.save(opts)
        }
      } else if (item.sourceType === 'expense' && item.sourceId) {
        const exp = await Expense.findById(item.sourceId, null, opts)
        if (exp) {
          debitAccId = exp.expenseAccountId || defaultOpexAcc._id
          exp.status = 'paid'
          await exp.save(opts)
        }
      } else if (item.sourceType === 'cash_advance' && item.sourceId) {
        debitAccId = caAcc._id
        const ca = await CashAdvance.findById(item.sourceId, null, opts)
        if (ca) {
          ca.status = 'disbursed'
          ca.disbursedAt = paymentDate
          ca.bankAccountId = bankAcc._id
          ca.outstandingAmount = Number(ca.approvedAmount || ca.requestedAmount || item.amount)
          await ca.save(opts)
        }
      } else if (item.sourceType === 'tax_payment' && item.sourceId) {
        const tp = await TaxPayment.findById(item.sourceId, null, opts)
        if (tp) {
          if (tp.taxType === 'pph23') debitAccId = pph23Acc._id
          else if (tp.taxType === 'pph21') debitAccId = pph21Acc._id
          else debitAccId = ppnOutAcc._id
          tp.status = 'paid'
          tp.paymentDate = paymentDate
          tp.bankAccountId = bankAcc._id
          tp.paidBy = actor.id
          tp.paidAt = new Date()
          await tp.save(opts)
        }
      }

      journalLines.push({
        accountId: debitAccId,
        debit: Number(item.amount),
        credit: 0,
        memo: `${pv.voucherNumber} — ${item.description}`,
      })
    }

    journalLines.push({
      accountId: bankAcc._id,
      debit: 0,
      credit: pv.totalAmount,
      memo: `Pembayaran ${pv.voucherNumber} (${pv.payeeName})`,
    })

    const journal = await coaJournalService.postJournalEntry({
      entryDate: paymentDate,
      referenceType: 'manual',
      referenceId: pv._id,
      description: `Payment Voucher ${pv.voucherNumber} — ${pv.payeeName} (Ref: ${payload.transferReference || '-'})`,
      lines: journalLines,
      createdBy: actor.id,
      session,
    })

    pv.status = 'paid'
    pv.bankAccountId = bankAcc._id
    pv.paidBy = actor.id
    pv.paidAt = paymentDate
    pv.transferReference = payload.transferReference || ''
    pv.transferReceiptUrl = payload.transferReceiptUrl || pv.transferReceiptUrl || null
    pv.journalEntryId = journal._id
    await pv.save(opts)

    return pv._id
  })

  await auditLogService.record({
    userId: actor.id,
    action: 'UPDATE',
    module: 'finance',
    entityType: 'PaymentVoucherPaid',
    entityId: updatedId,
    after: { status: 'paid', transferReference: payload.transferReference || '' },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return getVoucherById(updatedId)
}

module.exports = {
  getPayablePool,
  listVouchers,
  getVoucherById,
  createVoucher,
  approveVoucher,
  rejectVoucher,
  payVoucher,
}
