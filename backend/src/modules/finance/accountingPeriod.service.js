const AccountingPeriod = require('./accountingPeriod.model')
const JournalEntry = require('./journalEntry.model')
const auditLogService = require('../core/auditLog.service')
const ApiError = require('../../utils/apiError')

const getMonthRange = period => {
  const start = new Date(`${period}-01T00:00:00.000Z`)
  const end = new Date(start)
  end.setUTCMonth(end.getUTCMonth() + 1)
  return { start, end }
}

const computePeriodSnapshot = async period => {
  const { start, end } = getMonthRange(period)
  const journals = await JournalEntry.find({
    isDeleted: false,
    entryDate: { $gte: start, $lt: end },
  })
    .populate('lines.accountId', 'accountType')
    .lean()

  let totalRevenue = 0
  let totalExpense = 0

  for (const j of journals) {
    for (const l of (j.lines || [])) {
      const type = l.accountId?.accountType
      if (type === 'revenue')
        totalRevenue += Number(l.credit || 0) - Number(l.debit || 0)
      else if (type === 'expense')
        totalExpense += Number(l.debit || 0) - Number(l.credit || 0)
    }
  }

  return {
    journalCount: journals.length,
    totalRevenue,
    totalExpense,
    netProfit: totalRevenue - totalExpense,
  }
}

const listPeriods = async () => {
  const items = await AccountingPeriod.find({ isDeleted: false })
    .populate('closedBy', 'name')
    .populate('reopenedBy', 'name')
    .sort({ period: -1 })
    .lean()

  const closedCount = items.filter(i => i.status === 'closed').length
  return {
    summary: {
      totalConfigured: items.length,
      closedCount,
      openCount: items.length - closedCount,
    },
    items,
  }
}

const closePeriod = async ({ period, notes = '' }, actor, context = {}) => {
  if (!/^\d{4}-\d{2}$/.test(String(period || '')))
    throw new ApiError(400, 'Format periode harus YYYY-MM')

  const existing = await AccountingPeriod.findOne({ period, isDeleted: false })
  if (existing && existing.status === 'closed')
    throw new ApiError(400, `Periode ${period} sudah berstatus Tutup Buku (closed)`)

  const snapshot = await computePeriodSnapshot(period)

  const doc = await AccountingPeriod.findOneAndUpdate(
    { period, isDeleted: false },
    {
      $set: {
        status: 'closed',
        notes,
        snapshot,
        closedBy: actor.id,
        closedAt: new Date(),
      },
      $setOnInsert: {
        period,
        isDeleted: false,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  )
    .populate('closedBy', 'name')
    .lean()

  await auditLogService.record({
    userId: actor.id,
    action: 'UPDATE',
    module: 'finance',
    entityType: 'AccountingPeriodClose',
    entityId: doc._id,
    after: { period, status: 'closed', snapshot },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return doc
}

const reopenPeriod = async ({ period, notes = '' }, actor, context = {}) => {
  const doc = await AccountingPeriod.findOne({ period, isDeleted: false })
  if (!doc)
    throw new ApiError(404, `Periode ${period} tidak ditemukan`)
  if (doc.status !== 'closed')
    throw new ApiError(400, `Periode ${period} sudah berstatus open`)

  doc.status = 'open'
  doc.reopenedBy = actor.id
  doc.reopenedAt = new Date()
  if (notes) doc.notes = notes
  await doc.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'UPDATE',
    module: 'finance',
    entityType: 'AccountingPeriodReopen',
    entityId: doc._id,
    after: { period, status: 'open', notes },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return AccountingPeriod.findById(doc._id)
    .populate('closedBy', 'name')
    .populate('reopenedBy', 'name')
    .lean()
}

module.exports = {
  listPeriods,
  closePeriod,
  reopenPeriod,
}
