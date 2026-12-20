const TaxPayment = require('./taxPayment.model')
const PaymentVoucher = require('./paymentVoucher.model')
const Invoice = require('./invoice.model')
const ChartOfAccount = require('./chartOfAccount.model')
const JournalEntry = require('./journalEntry.model')
const coaJournalService = require('./coaJournal.service')
const auditLogService = require('../core/auditLog.service')
const docNumberGenerator = require('../../utils/docNumberGenerator')
const { runInTransaction } = require('../../utils/transactionHelper')
const ApiError = require('../../utils/apiError')
const { parseListQuery, buildMeta } = require('../../utils/queryHelper')

const getAccountBalanceByCode = async code => {
  const acc = await ChartOfAccount.findOne({ code, isDeleted: false }).lean()
  if (!acc) return 0

  const agg = await JournalEntry.aggregate([
    { $match: { isDeleted: false } },
    { $unwind: '$lines' },
    { $match: { 'lines.accountId': acc._id } },
    {
      $group: {
        _id: null,
        totalDebit: { $sum: '$lines.debit' },
        totalCredit: { $sum: '$lines.credit' },
      },
    },
  ])

  if (!agg.length) return 0
  const { totalDebit, totalCredit } = agg[0]
  return acc.normalBalance === 'credit'
    ? totalCredit - totalDebit
    : totalDebit - totalCredit
}

const getTaxSummary = async () => {
  const [ppnOutputBalance, ppnInputBalance, pph23Balance, pph21Balance, settledInvPayments, invoices] = await Promise.all([
    getAccountBalanceByCode('2102'),
    getAccountBalanceByCode('1105'),
    getAccountBalanceByCode('2103'),
    getAccountBalanceByCode('2105'),
    TaxPayment.find({
      isDeleted: false,
      taxType: 'ppn_invoice',
      status: { $ne: 'rejected' },
    })
      .select('invoiceIds')
      .lean(),
    Invoice.find({
      isDeleted: false,
      status: { $in: ['sent', 'partially_paid', 'paid'] },
      taxAmount: { $gt: 0 },
    })
      .populate('clientId', 'companyName')
      .select('invoiceNumber clientId issueDate subtotal discountAmount taxPercent taxAmount grandTotal status')
      .sort({ issueDate: -1 })
      .limit(200)
      .lean(),
  ])

  const settledIds = new Set()
  for (const tp of settledInvPayments) {
    for (const invId of (tp.invoiceIds || []))
      settledIds.add(String(invId))
  }

  const unsettledInvoices = invoices.filter(inv => !settledIds.has(String(inv._id)))

  return {
    balances: {
      ppnOutput: Math.max(0, ppnOutputBalance),
      ppnInput: Math.max(0, ppnInputBalance),
      ppnNetPayable: Math.max(0, ppnOutputBalance - ppnInputBalance),
      pph23: Math.max(0, pph23Balance),
      pph21: Math.max(0, pph21Balance),
    },
    unsettledInvoices,
  }
}

const listTaxPayments = async (query = {}) => {
  const { page, limit, skip, sort } = parseListQuery(query, ['createdAt', 'taxPeriod', 'paymentDate', 'netPayableAmount'])
  const filter = { isDeleted: false }

  if (query.status)
    filter.status = query.status
  if (query.taxType)
    filter.taxType = query.taxType
  if (query.taxPeriod)
    filter.taxPeriod = query.taxPeriod

  const [items, total] = await Promise.all([
    TaxPayment.find(filter)
      .populate('invoiceIds', 'invoiceNumber taxAmount grandTotal')
      .populate('bankAccountId', 'code name')
      .populate('requestedBy', 'name')
      .populate('approvedBy', 'name')
      .populate('paidBy', 'name')
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    TaxPayment.countDocuments(filter),
  ])

  return { items, meta: buildMeta({ page, limit, total }) }
}

const createTaxPayment = async (payload, actor, context = {}) => {
  let ppnOutputAmount = Number(payload.ppnOutputAmount || 0)
  const ppnInputAmount = Number(payload.ppnInputAmount || 0)
  let netPayableAmount = Number(payload.netPayableAmount || 0)
  const invoiceIds = Array.isArray(payload.invoiceIds) ? payload.invoiceIds : []

  if (payload.taxType === 'ppn_invoice') {
    if (!invoiceIds.length)
      throw new ApiError(400, 'Pilih minimal 1 invoice untuk pengajuan setor PPN per invoice')

    const existing = await TaxPayment.findOne({
      isDeleted: false,
      status: { $ne: 'rejected' },
      invoiceIds: { $in: invoiceIds },
    }).lean()

    if (existing)
      throw new ApiError(409, `Salah satu invoice sudah masuk pengajuan setor pajak ${existing.taxNumber}`)

    const invoices = await Invoice.find({ _id: { $in: invoiceIds }, isDeleted: false }).select('taxAmount status').lean()
    if (invoices.length !== invoiceIds.length)
      throw new ApiError(404, 'Sebagian invoice tidak ditemukan')

    ppnOutputAmount = invoices.reduce((s, i) => s + Number(i.taxAmount || 0), 0)
    if (ppnOutputAmount <= 0)
      throw new ApiError(400, 'Total PPN dari invoice terpilih harus lebih dari 0')

    netPayableAmount = ppnOutputAmount
  } else if (payload.taxType === 'ppn_masa') {
    if (ppnOutputAmount <= 0 && ppnInputAmount <= 0)
      throw new ApiError(400, 'Nominal PPN Keluaran atau PPN Masukan harus diisi')
    netPayableAmount = Math.max(0, ppnOutputAmount - ppnInputAmount)
  } else if (netPayableAmount <= 0) {
    throw new ApiError(400, 'Nominal setor pajak harus lebih dari 0')
  }

  const taxNumber = await docNumberGenerator.generate('TAX', 'finance')
  const created = await TaxPayment.create({
    taxNumber,
    taxType: payload.taxType,
    taxPeriod: payload.taxPeriod,
    invoiceIds,
    ppnOutputAmount,
    ppnInputAmount,
    netPayableAmount,
    ebillingCode: payload.ebillingCode || '',
    bankAccountId: payload.bankAccountId || null,
    notes: payload.notes || '',
    status: 'pending_approval',
    requestedBy: actor.id,
  })

  await auditLogService.record({
    userId: actor.id,
    action: 'CREATE',
    module: 'finance',
    entityType: 'TaxPayment',
    entityId: created._id,
    after: { taxNumber, taxType: created.taxType, netPayableAmount },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return TaxPayment.findById(created._id)
    .populate('invoiceIds', 'invoiceNumber taxAmount grandTotal')
    .populate('requestedBy', 'name')
    .lean()
}

const approveTaxPayment = async (id, actor, context = {}) => {
  const tp = await TaxPayment.findOne({ _id: id, isDeleted: false })
  if (!tp)
    throw new ApiError(404, 'Pengajuan setor pajak tidak ditemukan')
  if (tp.status !== 'pending_approval')
    throw new ApiError(400, 'Hanya pengajuan berstatus pending_approval yang dapat disetujui')

  tp.status = 'approved'
  tp.approvedBy = actor.id
  tp.approvedAt = new Date()
  await tp.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'APPROVE',
    module: 'finance',
    entityType: 'TaxPayment',
    entityId: tp._id,
    after: { status: 'approved' },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return tp.toObject()
}

const rejectTaxPayment = async (id, { rejectionNote = '' }, actor, context = {}) => {
  const tp = await TaxPayment.findOne({ _id: id, isDeleted: false })
  if (!tp)
    throw new ApiError(404, 'Pengajuan setor pajak tidak ditemukan')
  if (tp.status !== 'pending_approval')
    throw new ApiError(400, 'Hanya pengajuan berstatus pending_approval yang dapat ditolak')

  tp.status = 'rejected'
  tp.rejectedBy = actor.id
  tp.rejectedAt = new Date()
  tp.rejectionNote = rejectionNote
  await tp.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'REJECT',
    module: 'finance',
    entityType: 'TaxPayment',
    entityId: tp._id,
    after: { status: 'rejected', rejectionNote },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return tp.toObject()
}

const payTaxPayment = async (id, payload, actor, context = {}) => {
  const updatedId = await runInTransaction(async session => {
    const opts = session ? { session } : {}
    const activePv = await PaymentVoucher.findOne(
      {
        isDeleted: false,
        status: { $in: ['pending_approval', 'approved'] },
        'items.sourceType': 'tax_payment',
        'items.sourceId': id,
      },
      null,
      opts,
    ).select('voucherNumber').lean()
    if (activePv)
      throw new ApiError(400, `Setoran pajak ini sudah masuk ke Payment Voucher ${activePv.voucherNumber}. Selesaikan pembayaran melalui menu Payment Voucher.`)

    const tp = await TaxPayment.findOne({ _id: id, isDeleted: false }, null, opts)
    if (!tp)
      throw new ApiError(404, 'Pengajuan setor pajak tidak ditemukan')
    if (tp.status !== 'approved')
      throw new ApiError(400, 'Pengajuan setor pajak harus disetujui terlebih dahulu sebelum dibayarkan')

    const bankAcc = payload.bankAccountId
      ? await ChartOfAccount.findById(payload.bankAccountId, null, opts).lean()
      : await coaJournalService.getAccountByCode('1101', session)

    if (!bankAcc)
      throw new ApiError(404, 'Akun Kas & Bank tidak ditemukan')

    const paymentDate = payload.paymentDate ? new Date(payload.paymentDate) : new Date()
    const lines = []

    if (tp.taxType === 'ppn_invoice') {
      const ppnOutAcc = await coaJournalService.getAccountByCode('2102', session)
      lines.push(
        { accountId: ppnOutAcc._id, debit: tp.netPayableAmount, credit: 0, memo: `Setor PPN Keluaran ${tp.taxNumber}` },
        { accountId: bankAcc._id, debit: 0, credit: tp.netPayableAmount, memo: `Pembayaran PPN ${tp.taxNumber}` },
      )
    } else if (tp.taxType === 'ppn_masa') {
      const [ppnOutAcc, ppnInAcc] = await Promise.all([
        coaJournalService.getAccountByCode('2102', session),
        coaJournalService.getAccountByCode('1105', session),
      ])
      if (tp.ppnOutputAmount > 0)
        lines.push({ accountId: ppnOutAcc._id, debit: tp.ppnOutputAmount, credit: 0, memo: `Kompensasi PPN Keluaran ${tp.taxPeriod}` })
      if (tp.ppnInputAmount > 0)
        lines.push({ accountId: ppnInAcc._id, debit: 0, credit: tp.ppnInputAmount, memo: `Kredit PPN Masukan ${tp.taxPeriod}` })
      if (tp.netPayableAmount > 0)
        lines.push({ accountId: bankAcc._id, debit: 0, credit: tp.netPayableAmount, memo: `Setor PPN Kurang Bayar ${tp.taxPeriod}` })
    } else if (tp.taxType === 'pph23') {
      const pph23Acc = await coaJournalService.getAccountByCode('2103', session)
      lines.push(
        { accountId: pph23Acc._id, debit: tp.netPayableAmount, credit: 0, memo: `Setor Hutang PPh 23 ${tp.taxNumber}` },
        { accountId: bankAcc._id, debit: 0, credit: tp.netPayableAmount, memo: `Pembayaran PPh 23 ${tp.taxNumber}` },
      )
    } else if (tp.taxType === 'pph21') {
      const pph21Acc = await coaJournalService.getAccountByCode('2105', session)
      lines.push(
        { accountId: pph21Acc._id, debit: tp.netPayableAmount, credit: 0, memo: `Setor PPh 21 & BPJS ${tp.taxNumber}` },
        { accountId: bankAcc._id, debit: 0, credit: tp.netPayableAmount, memo: `Pembayaran PPh 21 ${tp.taxNumber}` },
      )
    }

    let journal = null
    if (lines.length >= 2) {
      journal = await coaJournalService.postJournalEntry({
        entryDate: paymentDate,
        referenceType: 'manual',
        referenceId: tp._id,
        description: `Setor Pajak ${tp.taxNumber} (${tp.taxType.toUpperCase()} ${tp.taxPeriod}) NTPN: ${payload.ntpn || '-'}`,
        lines,
        createdBy: actor.id,
        session,
      })
    }

    tp.status = 'paid'
    tp.ebillingCode = payload.ebillingCode !== undefined ? payload.ebillingCode : tp.ebillingCode
    tp.ntpn = payload.ntpn || ''
    tp.paymentDate = paymentDate
    tp.bankAccountId = bankAcc._id
    tp.receiptUrl = payload.receiptUrl || tp.receiptUrl || null
    tp.paidBy = actor.id
    tp.paidAt = new Date()
    tp.journalEntryId = journal?._id || null
    await tp.save(opts)

    return tp._id
  })

  await auditLogService.record({
    userId: actor.id,
    action: 'UPDATE',
    module: 'finance',
    entityType: 'TaxPaymentPaid',
    entityId: updatedId,
    after: { status: 'paid', ntpn: payload.ntpn || '' },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return TaxPayment.findById(updatedId)
    .populate('invoiceIds', 'invoiceNumber taxAmount grandTotal')
    .populate('bankAccountId', 'code name')
    .populate('paidBy', 'name')
    .lean()
}

module.exports = {
  getTaxSummary,
  listTaxPayments,
  createTaxPayment,
  approveTaxPayment,
  rejectTaxPayment,
  payTaxPayment,
}
