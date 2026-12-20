const OperationalBudget = require('./operationalBudget.model')
const PettyCashTransaction = require('./pettyCash.model')
const Expense = require('./expense.model')
const Payroll = require('../hris/payroll.model')
const ChartOfAccount = require('./chartOfAccount.model')
const coaJournalService = require('./coaJournal.service')
const auditLogService = require('../core/auditLog.service')
const docNumberGenerator = require('../../utils/docNumberGenerator')
const { runInTransaction } = require('../../utils/transactionHelper')
const ApiError = require('../../utils/apiError')

const BUDGET_CATEGORY_LABELS = {
  payroll: 'Gaji & Tunjangan Karyawan',
  petty_cash: 'Petty Cash (Kas Kecil)',
  utilities: 'Utilitas (Listrik, Air, Gas)',
  internet_telecom: 'Internet & Telekomunikasi',
  it_subscription: 'IT, Domain, SSL, Email & SaaS',
  office_supplies: 'ATK & Perlengkapan Kantor',
  rent_maintenance: 'Sewa & Pemeliharaan Kantor',
  transport: 'Transportasi & BBM Non-Proyek',
  other: 'Operasional Lainnya',
}

const getMonthRange = period => {
  const start = new Date(`${period}-01T00:00:00.000Z`)
  const nextMonth = new Date(start)
  nextMonth.setUTCMonth(nextMonth.getUTCMonth() + 1)
  return { start, end: nextMonth }
}

const ensurePettyCashAccount = async (session = null) => {
  const opts = session ? { session } : {}
  let acc = await ChartOfAccount.findOne({ code: '1106', isDeleted: false }, null, opts).lean()
  if (!acc) {
    const [created] = await ChartOfAccount.create(
      [
        {
          code: '1106',
          name: 'Kas Kecil (Petty Cash)',
          accountType: 'asset',
          normalBalance: 'debit',
          isSystem: true,
        },
      ],
      opts,
    )
    acc = created.toObject()
  }
  return acc
}

const listBudgets = async (query = {}) => {
  const period = query.period || new Date().toISOString().slice(0, 7)
  const { start, end } = getMonthRange(period)

  const [budgets, pettyExpenses, generalExpenses, paidPayrolls] = await Promise.all([
    OperationalBudget.find({ period, isDeleted: false })
      .populate('accountId', 'code name')
      .populate('createdBy', 'name')
      .sort({ category: 1 })
      .lean(),
    PettyCashTransaction.find({
      isDeleted: false,
      txType: 'expense',
      txDate: { $gte: start, $lt: end },
    })
      .select('category amount')
      .lean(),
    Expense.find({
      isDeleted: false,
      projectId: null,
      status: { $in: ['approved', 'paid'] },
      expenseDate: { $gte: start, $lt: end },
    })
      .select('category amount')
      .lean(),
    Payroll.find({
      isDeleted: false,
      status: 'paid',
      period,
    })
      .select('totalGrossPay')
      .lean(),
  ])

  const realizedByCategory = {}
  let pettyCashUsed = 0

  for (const tx of pettyExpenses) {
    const amt = Number(tx.amount || 0)
    pettyCashUsed += amt
    realizedByCategory[tx.category] = (realizedByCategory[tx.category] || 0) + amt
  }

  for (const exp of generalExpenses) {
    const cat = BUDGET_CATEGORY_LABELS[exp.category] ? exp.category : 'other'
    realizedByCategory[cat] = (realizedByCategory[cat] || 0) + Number(exp.amount || 0)
  }

  // Untuk kategori 'petty_cash' dan 'payroll', realisasi diambil otomatis dari mutasi Petty Cash & Payroll paid
  realizedByCategory.petty_cash = pettyCashUsed
  realizedByCategory.payroll = paidPayrolls.reduce((s, p) => s + Number(p.totalGrossPay || 0), 0)

  const rows = budgets.map(b => {
    const actualAmount = realizedByCategory[b.category] || 0
    const budgetAmount = Number(b.budgetAmount || 0)
    const remainingAmount = budgetAmount - actualAmount
    const usagePercent = budgetAmount > 0 ? Math.round((actualAmount / budgetAmount) * 100) : 0

    return {
      ...b,
      categoryLabel: BUDGET_CATEGORY_LABELS[b.category] || b.category,
      actualAmount,
      remainingAmount,
      usagePercent,
      isOverBudget: actualAmount > budgetAmount,
    }
  })

  const totalBudget = rows.reduce((s, r) => s + Number(r.budgetAmount || 0), 0)
  const totalActual = rows.reduce((s, r) => s + Number(r.actualAmount || 0), 0)
  const overBudgetCount = rows.filter(r => r.isOverBudget).length

  return {
    period,
    summary: {
      totalBudget,
      totalActual,
      totalRemaining: totalBudget - totalActual,
      overBudgetCount,
    },
    items: rows,
  }
}

const getAnnualBudgets = async (query = {}) => {
  const year = String(query.year || new Date().getFullYear()).slice(0, 4)
  const start = new Date(`${year}-01-01T00:00:00.000Z`)
  const end = new Date(`${Number(year) + 1}-01-01T00:00:00.000Z`)

  const [budgets, pettyExpenses, generalExpenses, paidPayrolls] = await Promise.all([
    OperationalBudget.find({
      period: { $regex: `^${year}-` },
      isDeleted: false,
    })
      .populate('accountId', 'code name')
      .lean(),
    PettyCashTransaction.find({
      isDeleted: false,
      txType: 'expense',
      txDate: { $gte: start, $lt: end },
    })
      .select('category amount')
      .lean(),
    Expense.find({
      isDeleted: false,
      projectId: null,
      status: { $in: ['approved', 'paid'] },
      expenseDate: { $gte: start, $lt: end },
    })
      .select('category amount')
      .lean(),
    Payroll.find({
      isDeleted: false,
      status: 'paid',
      period: { $regex: `^${year}-` },
    })
      .select('totalGrossPay')
      .lean(),
  ])

  const budgetByCat = new Map()
  for (const b of budgets) {
    const cur = budgetByCat.get(b.category) || {
      category: b.category,
      categoryLabel: BUDGET_CATEGORY_LABELS[b.category] || b.category,
      accountId: b.accountId || null,
      annualBudget: 0,
      monthsConfigured: 0,
      notes: b.notes || '',
    }
    cur.annualBudget += Number(b.budgetAmount || 0)
    cur.monthsConfigured += 1
    if (!cur.accountId && b.accountId) cur.accountId = b.accountId
    budgetByCat.set(b.category, cur)
  }

  const realizedByCategory = {}
  let pettyCashUsed = 0
  for (const tx of pettyExpenses) {
    const amt = Number(tx.amount || 0)
    pettyCashUsed += amt
    realizedByCategory[tx.category] = (realizedByCategory[tx.category] || 0) + amt
  }
  for (const exp of generalExpenses) {
    const cat = BUDGET_CATEGORY_LABELS[exp.category] ? exp.category : 'other'
    realizedByCategory[cat] = (realizedByCategory[cat] || 0) + Number(exp.amount || 0)
  }
  realizedByCategory.petty_cash = pettyCashUsed
  realizedByCategory.payroll = paidPayrolls.reduce((s, p) => s + Number(p.totalGrossPay || 0), 0)

  const rows = Array.from(budgetByCat.values())
    .sort((a, b) => a.category.localeCompare(b.category))
    .map(b => {
      const actualAmount = realizedByCategory[b.category] || 0
      const remainingAmount = b.annualBudget - actualAmount
      const usagePercent = b.annualBudget > 0 ? Math.round((actualAmount / b.annualBudget) * 100) : 0
      return {
        ...b,
        monthlyAverage: Math.round(b.annualBudget / 12),
        actualAmount,
        remainingAmount,
        usagePercent,
        isOverBudget: actualAmount > b.annualBudget,
      }
    })

  const totalBudget = rows.reduce((s, r) => s + r.annualBudget, 0)
  const totalActual = rows.reduce((s, r) => s + r.actualAmount, 0)

  return {
    year,
    summary: {
      totalBudget,
      monthlyBurnRate: Math.round(totalBudget / 12),
      totalActual,
      totalRemaining: totalBudget - totalActual,
      overBudgetCount: rows.filter(r => r.isOverBudget).length,
    },
    items: rows,
  }
}

const upsertAnnualBudget = async (payload, actor, context = {}) => {
  const year = String(payload.year)
  const annualAmount = Number(payload.annualAmount || 0)
  const monthlyBase = Math.floor(annualAmount / 12)
  const remainder = annualAmount - monthlyBase * 12

  const ops = []
  for (let m = 1; m <= 12; m++) {
    const period = `${year}-${String(m).padStart(2, '0')}`
    const amount = m === 12 ? monthlyBase + remainder : monthlyBase
    ops.push({
      updateOne: {
        filter: { period, category: payload.category, isDeleted: false },
        update: {
          $set: {
            accountId: payload.accountId || null,
            budgetAmount: amount,
            notes: payload.notes || `Alokasi OpEx Tahunan ${year}`,
          },
          $setOnInsert: {
            period,
            category: payload.category,
            createdBy: actor.id,
            isDeleted: false,
          },
        },
        upsert: true,
      },
    })
  }

  await OperationalBudget.bulkWrite(ops)

  await auditLogService.record({
    userId: actor.id,
    action: 'UPDATE',
    module: 'finance',
    entityType: 'AnnualOperationalBudget',
    entityId: null,
    after: { year, category: payload.category, annualAmount },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return getAnnualBudgets({ year })
}

const deleteAnnualBudget = async ({ year, category }, actor, context = {}) => {
  if (!year || !category)
    throw new ApiError(400, 'Tahun dan kategori wajib diisi')

  const result = await OperationalBudget.updateMany(
    { period: { $regex: `^${String(year).slice(0, 4)}-` }, category, isDeleted: false },
    { $set: { isDeleted: true, deletedAt: new Date() } },
  )

  if (!result.matchedCount)
    throw new ApiError(404, 'Data anggaran tahunan tidak ditemukan')

  await auditLogService.record({
    userId: actor.id,
    action: 'DELETE',
    module: 'finance',
    entityType: 'AnnualOperationalBudget',
    entityId: null,
    after: { year, category, deletedCount: result.modifiedCount },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return { deleted: true, deletedCount: result.modifiedCount }
}

const upsertBudget = async (payload, actor, context = {}) => {
  const existing = await OperationalBudget.findOne({
    period: payload.period,
    category: payload.category,
    isDeleted: false,
  })

  let saved
  if (existing) {
    existing.accountId = payload.accountId || existing.accountId || null
    existing.budgetAmount = Number(payload.budgetAmount)
    existing.notes = payload.notes !== undefined ? payload.notes : existing.notes
    await existing.save()
    saved = existing
  } else {
    saved = await OperationalBudget.create({
      period: payload.period,
      category: payload.category,
      accountId: payload.accountId || null,
      budgetAmount: Number(payload.budgetAmount),
      notes: payload.notes || '',
      createdBy: actor.id,
    })
  }

  await auditLogService.record({
    userId: actor.id,
    action: existing ? 'UPDATE' : 'CREATE',
    module: 'finance',
    entityType: 'OperationalBudget',
    entityId: saved._id,
    after: { period: saved.period, category: saved.category, budgetAmount: saved.budgetAmount },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return saved.toObject()
}

const deleteBudget = async (id, actor, context = {}) => {
  const budget = await OperationalBudget.findOne({ _id: id, isDeleted: false })
  if (!budget)
    throw new ApiError(404, 'Data anggaran tidak ditemukan')

  budget.isDeleted = true
  budget.deletedAt = new Date()
  await budget.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'DELETE',
    module: 'finance',
    entityType: 'OperationalBudget',
    entityId: budget._id,
    after: { isDeleted: true },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return { deleted: true }
}

const getPettyCashOverview = async (query = {}) => {
  const period = query.period || new Date().toISOString().slice(0, 7)
  const { start, end } = getMonthRange(period)

  const filter = { isDeleted: false }
  if (query.txType)
    filter.txType = query.txType
  if (query.category)
    filter.category = query.category

  const [allTx, listTx] = await Promise.all([
    PettyCashTransaction.find({ isDeleted: false }).select('txType txDate amount').lean(),
    PettyCashTransaction.find(filter)
      .populate('accountId', 'code name')
      .populate('createdBy', 'name')
      .sort({ txDate: -1, createdAt: -1 })
      .limit(100)
      .lean(),
  ])

  let balance = 0
  let monthlyTopup = 0
  let monthlyExpense = 0

  for (const tx of allTx) {
    const amt = Number(tx.amount || 0)
    const isThisMonth = tx.txDate && new Date(tx.txDate) >= start && new Date(tx.txDate) < end
    if (tx.txType === 'topup') {
      balance += amt
      if (isThisMonth) monthlyTopup += amt
    } else {
      balance -= amt
      if (isThisMonth) monthlyExpense += amt
    }
  }

  return {
    period,
    summary: {
      balance,
      monthlyTopup,
      monthlyExpense,
    },
    items: listTx,
  }
}

const topupPettyCash = async (payload, actor, context = {}) => {
  const amount = Number(payload.amount)
  if (!amount || amount <= 0)
    throw new ApiError(400, 'Nominal top-up harus lebih dari 0')

  const txNumber = await docNumberGenerator.generate('PC', 'finance')
  const txDate = payload.txDate ? new Date(payload.txDate) : new Date()

  const created = await runInTransaction(async session => {
    const opts = session ? { session } : {}
    const pettyAcc = await ensurePettyCashAccount(session)
    const bankAcc = await coaJournalService.getAccountByCode('1101', session)

    const [tx] = await PettyCashTransaction.create(
      [
        {
          txNumber,
          txType: 'topup',
          txDate,
          category: 'topup',
          accountId: pettyAcc._id,
          amount,
          description: payload.description || 'Top-Up Kas Kecil (Petty Cash)',
          receiptUrl: payload.receiptUrl || null,
          status: 'posted',
          createdBy: actor.id,
        },
      ],
      opts,
    )

    await coaJournalService.postJournal(
      {
        entryDate: txDate,
        referenceType: 'petty_cash_topup',
        referenceId: tx._id,
        description: `Top-Up Petty Cash ${txNumber}: ${tx.description}`,
        lines: [
          { accountId: pettyAcc._id, debit: amount, credit: 0, memo: 'Penambahan saldo Kas Kecil' },
          { accountId: bankAcc._id, debit: 0, credit: amount, memo: 'Transfer ke Kas Kecil' },
        ],
      },
      actor.id,
      session,
    )

    return tx.toObject()
  })

  await auditLogService.record({
    userId: actor.id,
    action: 'CREATE',
    module: 'finance',
    entityType: 'PettyCashTopup',
    entityId: created._id,
    after: { txNumber, amount },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return created
}

const assertMonthlyOpexBudgetExists = async dateValue => {
  const d = dateValue ? new Date(dateValue) : new Date()
  const period = d.toISOString().slice(0, 7)
  const budgets = await OperationalBudget.find({
    period,
    isDeleted: false,
    budgetAmount: { $gt: 0 },
  })
    .select('_id')
    .limit(1)
    .lean()

  if (!budgets.length) {
    throw new ApiError(
      400,
      `Anggaran OpEx bulanan untuk periode ${period} belum dibuat. Pengeluaran non-proyek tidak dapat diajukan sebelum anggaran bulanan diatur.`,
    )
  }

  return period
}

const recordPettyCashExpense = async (payload, actor, context = {}) => {
  await assertMonthlyOpexBudgetExists(payload.txDate)

  const amount = Number(payload.amount)
  if (!amount || amount <= 0)
    throw new ApiError(400, 'Nominal pengeluaran harus lebih dari 0')

  const overview = await getPettyCashOverview()
  if (overview.summary.balance < amount) {
    throw new ApiError(
      400,
      `Saldo Petty Cash tidak mencukupi (Saldo saat ini: Rp ${new Intl.NumberFormat('id-ID').format(overview.summary.balance)})`,
    )
  }

  const txNumber = await docNumberGenerator.generate('PC', 'finance')
  const txDate = payload.txDate ? new Date(payload.txDate) : new Date()

  const created = await runInTransaction(async session => {
    const opts = session ? { session } : {}
    const pettyAcc = await ensurePettyCashAccount(session)
    const expenseAcc = payload.accountId
      ? await ChartOfAccount.findOne({ _id: payload.accountId, isDeleted: false }, null, opts).lean()
      : await coaJournalService.getAccountByCode('6103', session)

    if (!expenseAcc)
      throw new ApiError(404, 'Akun beban COA tidak ditemukan')

    const [tx] = await PettyCashTransaction.create(
      [
        {
          txNumber,
          txType: 'expense',
          txDate,
          category: payload.category || 'other',
          accountId: expenseAcc._id,
          amount,
          description: payload.description,
          receiptUrl: payload.receiptUrl || null,
          status: 'posted',
          createdBy: actor.id,
        },
      ],
      opts,
    )

    await coaJournalService.postJournal(
      {
        entryDate: txDate,
        referenceType: 'petty_cash_expense',
        referenceId: tx._id,
        description: `Pengeluaran Petty Cash ${txNumber}: ${tx.description}`,
        lines: [
          { accountId: expenseAcc._id, debit: amount, credit: 0, memo: tx.description },
          { accountId: pettyAcc._id, debit: 0, credit: amount, memo: `Pembayaran Petty Cash ${txNumber}` },
        ],
      },
      actor.id,
      session,
    )

    return tx.toObject()
  })

  await auditLogService.record({
    userId: actor.id,
    action: 'CREATE',
    module: 'finance',
    entityType: 'PettyCashExpense',
    entityId: created._id,
    after: { txNumber, category: created.category, amount },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return created
}

module.exports = {
  listBudgets,
  getAnnualBudgets,
  upsertBudget,
  upsertAnnualBudget,
  deleteBudget,
  deleteAnnualBudget,
  getPettyCashOverview,
  topupPettyCash,
  recordPettyCashExpense,
  assertMonthlyOpexBudgetExists,
}
