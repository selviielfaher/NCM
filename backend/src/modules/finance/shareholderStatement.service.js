const Shareholder = require('./shareholder.model')
const DividendDistribution = require('./dividend.model')
const ChartOfAccount = require('./chartOfAccount.model')
const JournalEntry = require('./journalEntry.model')
const coaJournalService = require('./coaJournal.service')
const auditLogService = require('../core/auditLog.service')
const docNumberGenerator = require('../../utils/docNumberGenerator')
const { runInTransaction } = require('../../utils/transactionHelper')
const ApiError = require('../../utils/apiError')

// ---- Shareholders ----
const listShareholders = async () => {
  const items = await Shareholder.find({ isDeleted: false })
    .sort({ ownershipPercent: -1, name: 1 })
    .lean()

  const totalOwnershipPercent = Number(
    items.reduce((s, sh) => s + Number(sh.ownershipPercent || 0), 0).toFixed(2),
  )
  const totalPaidInCapital = items.reduce((s, sh) => s + Number(sh.paidInCapital || 0), 0)

  return {
    summary: {
      count: items.length,
      totalOwnershipPercent,
      totalPaidInCapital,
    },
    items,
  }
}

const createShareholder = async (payload, actor, context = {}) => {
  const existing = await Shareholder.find({ isDeleted: false }).select('ownershipPercent').lean()
  const currentTotal = existing.reduce((s, sh) => s + Number(sh.ownershipPercent || 0), 0)
  const nextPct = Number(payload.ownershipPercent || 0)

  if (currentTotal + nextPct > 100.001) {
    throw new ApiError(
      400,
      `Total kepemilikan saham melebihi 100% (Saat ini: ${currentTotal.toFixed(2)}%, sisa: ${(100 - currentTotal).toFixed(2)}%)`,
    )
  }

  const created = await runInTransaction(async session => {
    const opts = session ? { session } : {}
    const [doc] = await Shareholder.create(
      [
        {
          name: payload.name,
          email: payload.email || '',
          phone: payload.phone || '',
          identityNumber: payload.identityNumber || '',
          ownershipPercent: nextPct,
          paidInCapital: Number(payload.paidInCapital || 0),
          joinDate: payload.joinDate ? new Date(payload.joinDate) : new Date(),
          notes: payload.notes || '',
          createdBy: actor.id,
        },
      ],
      opts,
    )

    if (payload.recordCapitalJournal && Number(payload.paidInCapital || 0) > 0) {
      const bankAcc = await coaJournalService.getAccountByCode('1101', session)
      const equityAcc = await coaJournalService.getAccountByCode('3101', session)
      const amount = Number(payload.paidInCapital)

      await coaJournalService.postJournal(
        {
          entryDate: doc.joinDate,
          referenceType: 'manual',
          referenceId: doc._id,
          description: `Setoran Modal Pemegang Saham: ${doc.name} (${doc.ownershipPercent}%)`,
          lines: [
            { accountId: bankAcc._id, debit: amount, credit: 0, memo: `Setoran modal ${doc.name}` },
            { accountId: equityAcc._id, debit: 0, credit: amount, memo: `Modal disetor ${doc.name}` },
          ],
        },
        actor.id,
        session,
      )
    }

    return doc.toObject()
  })

  await auditLogService.record({
    userId: actor.id,
    action: 'CREATE',
    module: 'finance',
    entityType: 'Shareholder',
    entityId: created._id,
    after: { name: created.name, ownershipPercent: created.ownershipPercent, paidInCapital: created.paidInCapital },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return created
}

const updateShareholder = async (id, payload, actor, context = {}) => {
  const sh = await Shareholder.findOne({ _id: id, isDeleted: false })
  if (!sh)
    throw new ApiError(404, 'Pemegang saham tidak ditemukan')

  if (payload.ownershipPercent !== undefined) {
    const others = await Shareholder.find({ _id: { $ne: id }, isDeleted: false }).select('ownershipPercent').lean()
    const otherTotal = others.reduce((s, o) => s + Number(o.ownershipPercent || 0), 0)
    if (otherTotal + Number(payload.ownershipPercent) > 100.001) {
      throw new ApiError(
        400,
        `Total kepemilikan saham melebihi 100% (Pemegang saham lain: ${otherTotal.toFixed(2)}%)`,
      )
    }
  }

  const fields = ['name', 'email', 'phone', 'identityNumber', 'ownershipPercent', 'paidInCapital', 'notes', 'isActive']
  for (const f of fields) {
    if (payload[f] !== undefined)
      sh[f] = payload[f]
  }
  if (payload.joinDate !== undefined)
    sh.joinDate = new Date(payload.joinDate)

  await sh.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'UPDATE',
    module: 'finance',
    entityType: 'Shareholder',
    entityId: sh._id,
    after: { name: sh.name, ownershipPercent: sh.ownershipPercent },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return sh.toObject()
}

const deleteShareholder = async (id, actor, context = {}) => {
  const sh = await Shareholder.findOne({ _id: id, isDeleted: false })
  if (!sh)
    throw new ApiError(404, 'Pemegang saham tidak ditemukan')

  sh.isDeleted = true
  sh.deletedAt = new Date()
  await sh.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'DELETE',
    module: 'finance',
    entityType: 'Shareholder',
    entityId: sh._id,
    after: { isDeleted: true },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return { deleted: true }
}

// ---- Dividend Distribution ----
const listDividends = async () => {
  const items = await DividendDistribution.find({ isDeleted: false })
    .populate('bankAccountId', 'code name')
    .populate('createdBy', 'name')
    .sort({ distributionDate: -1, createdAt: -1 })
    .lean()

  const totalDistributed = items.reduce((s, d) => s + Number(d.totalAmount || 0), 0)
  return { totalDistributed, items }
}

const distributeDividend = async (payload, actor, context = {}) => {
  const totalAmount = Number(payload.totalAmount)
  if (!totalAmount || totalAmount <= 0)
    throw new ApiError(400, 'Total nominal dividen harus lebih dari 0')

  const shareholders = await Shareholder.find({ isDeleted: false, isActive: true, ownershipPercent: { $gt: 0 } })
    .sort({ ownershipPercent: -1 })
    .lean()

  if (!shareholders.length)
    throw new ApiError(400, 'Belum ada pemegang saham aktif untuk menerima pembagian dividen')

  const totalPct = shareholders.reduce((s, sh) => s + Number(sh.ownershipPercent || 0), 0)
  if (totalPct <= 0)
    throw new ApiError(400, 'Total persentase kepemilikan saham masih 0%')

  let allocatedSum = 0
  const allocations = shareholders.map((sh, idx) => {
    const sharePct = Number(sh.ownershipPercent || 0)
    let amount = idx === shareholders.length - 1
      ? Math.max(0, totalAmount - allocatedSum)
      : Math.round((totalAmount * sharePct) / totalPct)
    allocatedSum += amount

    return {
      shareholderId: sh._id,
      name: sh.name,
      ownershipPercent: sharePct,
      amount,
    }
  })

  const distributionNumber = await docNumberGenerator.generate('DIV', 'finance')
  const distributionDate = payload.distributionDate ? new Date(payload.distributionDate) : new Date()

  const created = await runInTransaction(async session => {
    const opts = session ? { session } : {}
    const bankAcc = payload.bankAccountId
      ? await ChartOfAccount.findOne({ _id: payload.bankAccountId, isDeleted: false }, null, opts).lean()
      : await coaJournalService.getAccountByCode('1101', session)

    if (!bankAcc)
      throw new ApiError(404, 'Akun Kas/Bank tidak ditemukan')

    const equityAcc = await coaJournalService.getAccountByCode('3101', session)

    const [doc] = await DividendDistribution.create(
      [
        {
          distributionNumber,
          period: payload.period,
          distributionDate,
          totalAmount,
          bankAccountId: bankAcc._id,
          allocations,
          notes: payload.notes || '',
          status: 'paid',
          createdBy: actor.id,
        },
      ],
      opts,
    )

    await coaJournalService.postJournal(
      {
        entryDate: distributionDate,
        referenceType: 'manual',
        referenceId: doc._id,
        description: `Pembagian Dividen ${distributionNumber} (${payload.period})`,
        lines: [
          { accountId: equityAcc._id, debit: totalAmount, credit: 0, memo: `Pembagian dividen periode ${payload.period}` },
          { accountId: bankAcc._id, debit: 0, credit: totalAmount, memo: `Pembayaran dividen ${distributionNumber}` },
        ],
      },
      actor.id,
      session,
    )

    return doc.toObject()
  })

  await auditLogService.record({
    userId: actor.id,
    action: 'CREATE',
    module: 'finance',
    entityType: 'DividendDistribution',
    entityId: created._id,
    after: { distributionNumber, totalAmount, period: payload.period },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return created
}

// ---- Company Income Statement & Balance Sheet ----
const getCompanyStatements = async (query = {}) => {
  const accounts = await ChartOfAccount.find({ isDeleted: false }).sort({ code: 1 }).lean()

  const journalFilter = { status: 'posted' }
  if (query.asOfDate) {
    const end = new Date(query.asOfDate)
    end.setHours(23, 59, 59, 999)
    journalFilter.entryDate = { $lte: end }
  }

  const entries = await JournalEntry.find(journalFilter).select('entryDate lines').lean()

  const startDate = query.startDate ? new Date(query.startDate) : null
  const endDate = query.endDate ? new Date(query.endDate) : null
  if (endDate) endDate.setHours(23, 59, 59, 999)

  const bsBalances = new Map() // All posted up to asOfDate
  const plBalances = new Map() // Within [startDate, endDate] if specified

  for (const entry of entries) {
    const eDate = new Date(entry.entryDate)
    const inPlRange = (!startDate || eDate >= startDate) && (!endDate || eDate <= endDate)

    for (const line of entry.lines || []) {
      const accId = String(line.accountId)
      const debit = Number(line.debit || 0)
      const credit = Number(line.credit || 0)

      const curBs = bsBalances.get(accId) || { debit: 0, credit: 0 }
      curBs.debit += debit
      curBs.credit += credit
      bsBalances.set(accId, curBs)

      if (inPlRange) {
        const curPl = plBalances.get(accId) || { debit: 0, credit: 0 }
        curPl.debit += debit
        curPl.credit += credit
        plBalances.set(accId, curPl)
      }
    }
  }

  const revenues = []
  const expenses = []
  const assets = []
  const liabilities = []
  const equities = []

  let allTimeRevenue = 0
  let allTimeExpense = 0

  for (const acc of accounts) {
    const id = String(acc._id)
    const bs = bsBalances.get(id) || { debit: 0, credit: 0 }
    const pl = plBalances.get(id) || { debit: 0, credit: 0 }

    const bsNet = acc.normalBalance === 'debit' ? (bs.debit - bs.credit) : (bs.credit - bs.debit)
    const plNet = acc.normalBalance === 'debit' ? (pl.debit - pl.credit) : (pl.credit - pl.debit)

    if (acc.accountType === 'revenue') {
      allTimeRevenue += bsNet
      if (plNet !== 0)
        revenues.push({ code: acc.code, name: acc.name, amount: plNet })
    } else if (acc.accountType === 'expense') {
      allTimeExpense += bsNet
      if (plNet !== 0)
        expenses.push({ code: acc.code, name: acc.name, amount: plNet })
    } else if (acc.accountType === 'asset') {
      if (bsNet !== 0)
        assets.push({ code: acc.code, name: acc.name, amount: bsNet })
    } else if (acc.accountType === 'liability') {
      if (bsNet !== 0)
        liabilities.push({ code: acc.code, name: acc.name, amount: bsNet })
    } else if (acc.accountType === 'equity') {
      if (bsNet !== 0)
        equities.push({ code: acc.code, name: acc.name, amount: bsNet })
    }
  }

  const totalRevenue = revenues.reduce((s, r) => s + r.amount, 0)
  const totalExpense = expenses.reduce((s, e) => s + e.amount, 0)
  const netProfit = totalRevenue - totalExpense
  const netMarginPercent = totalRevenue > 0 ? Number(((netProfit / totalRevenue) * 100).toFixed(2)) : 0

  const currentEarnings = allTimeRevenue - allTimeExpense
  const totalAssets = assets.reduce((s, a) => s + a.amount, 0)
  const totalLiabilities = liabilities.reduce((s, l) => s + l.amount, 0)
  const totalEquity = equities.reduce((s, eq) => s + eq.amount, 0) + currentEarnings

  return {
    incomeStatement: {
      revenues,
      expenses,
      totalRevenue,
      totalExpense,
      netProfit,
      netMarginPercent,
    },
    balanceSheet: {
      assets,
      liabilities,
      equities,
      currentEarnings,
      totalAssets,
      totalLiabilities,
      totalEquity,
      totalLiabilitiesAndEquity: totalLiabilities + totalEquity,
      isBalanced: Math.abs(totalAssets - (totalLiabilities + totalEquity)) <= 1,
    },
  }
}

module.exports = {
  listShareholders,
  createShareholder,
  updateShareholder,
  deleteShareholder,
  listDividends,
  distributeDividend,
  getCompanyStatements,
}
