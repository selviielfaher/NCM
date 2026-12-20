const CashAdvance = require('./cashAdvance.model')
const Expense = require('./expense.model')
const PaymentVoucher = require('./paymentVoucher.model')
const Project = require('../project/project.model')
const coaJournalService = require('./coaJournal.service')
const { assertMonthlyOpexBudgetExists } = require('./budgetPettyCash.service')
const { assertProjectHasRab } = require('../project/projectRabGuard')
const auditLogService = require('../core/auditLog.service')
const docNumberGenerator = require('../../utils/docNumberGenerator')
const { runInTransaction } = require('../../utils/transactionHelper')
const ApiError = require('../../utils/apiError')
const { hasPermission } = require('../../middlewares/rbac.middleware')
const { parseListQuery, buildMeta } = require('../../utils/queryHelper')

const DIRECTOR_APPROVAL_THRESHOLD = 5000000

const hasRoleCode = (actor, code) => (actor.roles || []).some(r => r.code === code)
const canSeeAllFinance = actor => hasPermission(actor.permissions, 'finance:ledger:read')
  || hasPermission(actor.permissions, 'finance:report:read')
  || hasPermission(actor.permissions, 'finance:cash_advance:disburse')

// ---- Cash Advances (Kasbon) ----
const listCashAdvances = async (query, actor) => {
  const { page, limit, skip, sort } = parseListQuery(query, ['createdAt', 'requestedAmount'])
  const filter = { isDeleted: false }

  if (!canSeeAllFinance(actor)) {
    if (hasRoleCode(actor, 'pm')) {
      const managedProjects = await Project.find({ pmId: actor.id, isDeleted: false }).select('_id').lean()
      const projIds = managedProjects.map(p => p._id)
      filter.$or = [{ requesterId: actor.id }, { projectId: { $in: projIds } }]
    } else {
      filter.requesterId = actor.id
    }
  }

  if (query.status)
    filter.status = query.status
  if (query.projectId)
    filter.projectId = query.projectId

  const [items, total] = await Promise.all([
    CashAdvance.find(filter)
      .populate('requesterId', 'name email')
      .populate('projectId', 'projectNumber name pmId')
      .populate('bankAccountId', 'code name')
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    CashAdvance.countDocuments(filter),
  ])

  return { items, meta: buildMeta({ page, limit, total }) }
}

const createCashAdvance = async (payload, actor, context = {}) => {
  const project = await Project.findOne({ _id: payload.projectId, isDeleted: false }).lean()
  if (!project)
    throw new ApiError(404, 'Proyek tidak ditemukan')

  await assertProjectHasRab(payload.projectId, 'cashAdvance')

  const advanceNumber = await docNumberGenerator.generate('CA', 'finance')
  const requiresDirectorApproval = Number(payload.requestedAmount) > DIRECTOR_APPROVAL_THRESHOLD

  // Jika pembuat kasbon adalah PM proyek itu sendiri, langsung lompat ke pending_finance
  const isSelfPm = project.pmId?.toString() === actor.id || hasRoleCode(actor, 'pm')
  const initialStatus = isSelfPm ? 'pending_finance' : 'pending_pm'

  const created = await CashAdvance.create({
    advanceNumber,
    requesterId: actor.id,
    requesterRole: actor.roles?.[0]?.code || '',
    projectId: project._id,
    purpose: payload.purpose,
    requestedAmount: payload.requestedAmount,
    approvedAmount: payload.requestedAmount,
    outstandingAmount: 0,
    requiresDirectorApproval,
    status: initialStatus,
  })

  await auditLogService.record({
    userId: actor.id,
    action: 'CREATE',
    module: 'finance',
    entityType: 'CashAdvance',
    entityId: created._id,
    after: { advanceNumber: created.advanceNumber, requestedAmount: created.requestedAmount, requiresDirectorApproval },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return CashAdvance.findById(created._id)
    .populate('requesterId', 'name email')
    .populate('projectId', 'projectNumber name')
    .lean()
}

const approveCashAdvance = async (id, { approvedAmount, note = '' }, actor, context = {}) => {
  const ca = await CashAdvance.findOne({ _id: id, isDeleted: false })
  if (!ca)
    throw new ApiError(404, 'Pengajuan kasbon tidak ditemukan')

  if (approvedAmount !== undefined)
    ca.approvedAmount = approvedAmount

  const isSuper = actor.permissions.includes('*')

  if (ca.status === 'pending_pm') {
    if (!isSuper && !hasRoleCode(actor, 'pm') && !hasRoleCode(actor, 'director'))
      throw new ApiError(403, 'Tahap ini memerlukan approval Project Manager (PM)')
    ca.approvals.pm = { by: actor.id, at: new Date(), note }
    ca.status = 'pending_finance'
  } else if (ca.status === 'pending_finance') {
    if (!isSuper && !hasRoleCode(actor, 'finance') && !hasRoleCode(actor, 'director'))
      throw new ApiError(403, 'Tahap ini memerlukan approval Finance')
    ca.approvals.finance = { by: actor.id, at: new Date(), note }
    ca.status = ca.requiresDirectorApproval ? 'pending_director' : 'approved'
  } else if (ca.status === 'pending_director') {
    if (!isSuper && !hasRoleCode(actor, 'director'))
      throw new ApiError(403, 'Kasbon > Rp 5.000.000 wajib disetujui Director')
    ca.approvals.director = { by: actor.id, at: new Date(), note }
    ca.status = 'approved'
  } else {
    throw new ApiError(400, `Kasbon berstatus "${ca.status}" tidak dalam tahap approval`)
  }

  await ca.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'APPROVE',
    module: 'finance',
    entityType: 'CashAdvance',
    entityId: ca._id,
    after: { status: ca.status, approvedAmount: ca.approvedAmount, note },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return CashAdvance.findById(ca._id)
    .populate('requesterId', 'name email')
    .populate('projectId', 'projectNumber name')
    .lean()
}

const rejectCashAdvance = async (id, { note }, actor, context = {}) => {
  const ca = await CashAdvance.findOne({ _id: id, isDeleted: false })
  if (!ca)
    throw new ApiError(404, 'Pengajuan kasbon tidak ditemukan')

  if (!['pending_pm', 'pending_finance', 'pending_director'].includes(ca.status))
    throw new ApiError(400, 'Kasbon ini sudah tidak dapat ditolak')

  ca.status = 'rejected'
  if (hasRoleCode(actor, 'director'))
    ca.approvals.director = { by: actor.id, at: new Date(), note }
  else if (hasRoleCode(actor, 'finance'))
    ca.approvals.finance = { by: actor.id, at: new Date(), note }
  else
    ca.approvals.pm = { by: actor.id, at: new Date(), note }

  await ca.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'APPROVE',
    module: 'finance',
    entityType: 'CashAdvance',
    entityId: ca._id,
    after: { status: 'rejected', note },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return ca.toObject()
}

const assertNotLockedInVoucher = async (sourceType, sourceId, session = null) => {
  const opts = session ? { session } : {}
  const activePv = await PaymentVoucher.findOne(
    {
      isDeleted: false,
      status: { $in: ['pending_approval', 'approved'] },
      'items.sourceType': sourceType,
      'items.sourceId': sourceId,
    },
    null,
    opts,
  ).select('voucherNumber').lean()

  if (activePv) {
    throw new ApiError(
      400,
      `Dokumen ini sudah masuk ke Payment Voucher ${activePv.voucherNumber}. Selesaikan pembayaran melalui menu Payment Voucher.`,
    )
  }
}

const disburseCashAdvance = async (id, { bankAccountId }, actor, context = {}) => {
  const updatedId = await runInTransaction(async session => {
    const opts = session ? { session } : {}
    await assertNotLockedInVoucher('cash_advance', id, session)
    const ca = await CashAdvance.findOne({ _id: id, isDeleted: false }, null, opts)
    if (!ca)
      throw new ApiError(404, 'Pengajuan kasbon tidak ditemukan')
    if (ca.status !== 'approved')
      throw new ApiError(400, 'Hanya kasbon berstatus approved yang dapat dicairkan')

    const amount = ca.approvedAmount || ca.requestedAmount
    ca.status = 'disbursed'
    ca.disbursedAt = new Date()
    ca.bankAccountId = bankAccountId
    ca.outstandingAmount = amount
    await ca.save(opts)

    const caAcc = await coaJournalService.getAccountByCode('1103', session)
    await coaJournalService.postJournalEntry({
      referenceType: 'cash_advance',
      referenceId: ca._id,
      projectId: ca.projectId,
      description: `Pencairan Kasbon ${ca.advanceNumber}`,
      lines: [
        { accountId: caAcc._id, debit: amount, credit: 0, memo: ca.advanceNumber },
        { accountId: bankAccountId, debit: 0, credit: amount, memo: ca.advanceNumber },
      ],
      createdBy: actor.id,
      session,
    })

    return ca._id
  })

  await auditLogService.record({
    userId: actor.id,
    action: 'UPDATE',
    module: 'finance',
    entityType: 'CashAdvanceDisburse',
    entityId: updatedId,
    after: { status: 'disbursed', bankAccountId },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return CashAdvance.findById(updatedId)
    .populate('requesterId', 'name email')
    .populate('projectId', 'projectNumber name')
    .lean()
}

const settleCashAdvance = async (id, { settlementItems = [], returnedAmount = 0, bankAccountId = null }, actor, context = {}) => {
  const updatedId = await runInTransaction(async session => {
    const opts = session ? { session } : {}
    const ca = await CashAdvance.findOne({ _id: id, isDeleted: false }, null, opts)
    if (!ca)
      throw new ApiError(404, 'Pengajuan kasbon tidak ditemukan')

    if (!['disbursed', 'partially_settled'].includes(ca.status))
      throw new ApiError(400, 'Settlement hanya dapat dilakukan pada kasbon berstatus disbursed atau partially_settled')

    if (!canSeeAllFinance(actor) && ca.requesterId.toString() !== actor.id)
      throw new ApiError(403, 'Anda hanya dapat melakukan settlement atas kasbon milik sendiri')

    const addedSettled = settlementItems.reduce((sum, i) => sum + (Number(i.amount) || 0), 0)
    const addedReturned = Number(returnedAmount) || 0

    if (addedSettled === 0 && addedReturned === 0)
      throw new ApiError(400, 'Masukkan minimal 1 nota belanja atau nominal pengembalian sisa kasbon')

    ca.settlementItems.push(...settlementItems)
    ca.settledAmount += addedSettled
    ca.returnedAmount += addedReturned

    const approved = ca.approvedAmount || ca.requestedAmount
    const prevOutstanding = ca.outstandingAmount
    ca.outstandingAmount = approved - ca.settledAmount - ca.returnedAmount

    if (ca.outstandingAmount <= 0)
      ca.status = 'settled'
    else
      ca.status = 'partially_settled'

    await ca.save(opts)

    // Auto Jurnal Settlement Kasbon (termasuk penanganan over-spent -> Hutang Reimburse 2104)
    const [expProjAcc, caAcc, reimbPayAcc, defaultBankAcc] = await Promise.all([
      coaJournalService.getAccountByCode('5103', session),
      coaJournalService.getAccountByCode('1103', session),
      coaJournalService.getAccountByCode('2104', session),
      coaJournalService.getAccountByCode('1101', session),
    ])

    const totalDebitSide = addedSettled + addedReturned
    const creditToCa = Math.min(Math.max(0, prevOutstanding), totalDebitSide)
    const overSpentCredit = Math.max(0, totalDebitSide - creditToCa)

    const lines = []
    if (addedSettled > 0)
      lines.push({ accountId: expProjAcc._id, debit: addedSettled, credit: 0, memo: `Settlement ${ca.advanceNumber}` })
    if (addedReturned > 0)
      lines.push({ accountId: bankAccountId || ca.bankAccountId || defaultBankAcc._id, debit: addedReturned, credit: 0, memo: `Pengembalian ${ca.advanceNumber}` })
    if (creditToCa > 0)
      lines.push({ accountId: caAcc._id, debit: 0, credit: creditToCa, memo: `Pelunasan Kasbon ${ca.advanceNumber}` })
    if (overSpentCredit > 0)
      lines.push({ accountId: reimbPayAcc._id, debit: 0, credit: overSpentCredit, memo: `Over-spent Reimburse ${ca.advanceNumber}` })

    if (lines.length >= 2) {
      await coaJournalService.postJournalEntry({
        referenceType: 'cash_advance_settlement',
        referenceId: ca._id,
        projectId: ca.projectId,
        description: `Settlement Kasbon ${ca.advanceNumber}`,
        lines,
        createdBy: actor.id,
        session,
      })
    }

    return ca._id
  })

  await auditLogService.record({
    userId: actor.id,
    action: 'UPDATE',
    module: 'finance',
    entityType: 'CashAdvanceSettle',
    entityId: updatedId,
    after: { returnedAmount, itemCount: settlementItems.length },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return CashAdvance.findById(updatedId)
    .populate('requesterId', 'name email')
    .populate('projectId', 'projectNumber name')
    .lean()
}

// ---- Expenses / Reimburse ----
const listExpenses = async (query, actor) => {
  const { page, limit, skip, sort } = parseListQuery(query, ['createdAt', 'expenseDate', 'amount'])
  const filter = { isDeleted: false }

  if (!canSeeAllFinance(actor))
    filter.requesterId = actor.id
  if (query.status)
    filter.status = query.status
  if (query.projectId)
    filter.projectId = query.projectId

  const [items, total] = await Promise.all([
    Expense.find(filter)
      .populate('requesterId', 'name email')
      .populate('projectId', 'projectNumber name')
      .populate('expenseAccountId', 'code name')
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    Expense.countDocuments(filter),
  ])

  return { items, meta: buildMeta({ page, limit, total }) }
}

const createExpense = async (payload, actor, context = {}) => {
  if (payload.projectId)
    await assertProjectHasRab(payload.projectId, 'expense')
  else
    await assertMonthlyOpexBudgetExists(payload.expenseDate)

  const expenseNumber = await docNumberGenerator.generate('EXP', 'finance')
  const requiresDirectorApproval = Number(payload.amount) > DIRECTOR_APPROVAL_THRESHOLD

  let expenseAccountId = payload.expenseAccountId || null
  if (!expenseAccountId) {
    const defaultCode = payload.projectId ? '5103' : '6103'
    const defaultAcc = await coaJournalService.getAccountByCode(defaultCode)
    expenseAccountId = defaultAcc._id
  }

  const created = await Expense.create({
    expenseNumber,
    requesterId: actor.id,
    projectId: payload.projectId || null,
    expenseAccountId,
    category: payload.category || 'operational',
    expenseDate: payload.expenseDate ? new Date(payload.expenseDate) : new Date(),
    amount: payload.amount,
    description: payload.description,
    receiptUrl: payload.receiptUrl || null,
    status: 'pending_finance',
    requiresDirectorApproval,
  })

  await auditLogService.record({
    userId: actor.id,
    action: 'CREATE',
    module: 'finance',
    entityType: 'Expense',
    entityId: created._id,
    after: { expenseNumber: created.expenseNumber, amount: created.amount },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return Expense.findById(created._id)
    .populate('requesterId', 'name email')
    .populate('projectId', 'projectNumber name')
    .populate('expenseAccountId', 'code name')
    .lean()
}

const updateExpense = async (id, payload, actor, context = {}) => {
  const updatedId = await runInTransaction(async session => {
    const opts = session ? { session } : {}
    const exp = await Expense.findOne({ _id: id, isDeleted: false }, null, opts)
    if (!exp)
      throw new ApiError(404, 'Reimburse / Expense tidak ditemukan')

    const prevStatus = exp.status
    if (payload.description !== undefined)
      exp.description = payload.description
    if (payload.receiptUrl !== undefined)
      exp.receiptUrl = payload.receiptUrl || null
    if (payload.status)
      exp.status = payload.status

    await exp.save(opts)

    if (payload.status === 'paid' && prevStatus !== 'paid') {
      await assertNotLockedInVoucher('expense', exp._id, session)
      const bankAcc = await coaJournalService.getAccountByCode('1101', session)
      await coaJournalService.postJournalEntry({
        entryDate: exp.expenseDate,
        referenceType: 'expense',
        referenceId: exp._id,
        projectId: exp.projectId,
        description: `Pembayaran Reimburse/Expense ${exp.expenseNumber}`,
        lines: [
          { accountId: exp.expenseAccountId, debit: exp.amount, credit: 0, memo: exp.expenseNumber },
          { accountId: bankAcc._id, debit: 0, credit: exp.amount, memo: exp.expenseNumber },
        ],
        createdBy: actor.id,
        session,
      })
    }

    return exp._id
  })

  await auditLogService.record({
    userId: actor.id,
    action: 'UPDATE',
    module: 'finance',
    entityType: 'Expense',
    entityId: updatedId,
    after: { status: payload.status },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return Expense.findById(updatedId)
    .populate('requesterId', 'name email')
    .populate('projectId', 'projectNumber name')
    .populate('expenseAccountId', 'code name')
    .lean()
}

module.exports = {
  listCashAdvances,
  createCashAdvance,
  approveCashAdvance,
  rejectCashAdvance,
  disburseCashAdvance,
  settleCashAdvance,
  listExpenses,
  createExpense,
  updateExpense,
}
