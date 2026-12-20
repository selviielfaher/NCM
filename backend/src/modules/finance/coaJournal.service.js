const ChartOfAccount = require('./chartOfAccount.model')
const JournalEntry = require('./journalEntry.model')
const AccountingPeriod = require('./accountingPeriod.model')
const auditLogService = require('../core/auditLog.service')
const docNumberGenerator = require('../../utils/docNumberGenerator')
const ApiError = require('../../utils/apiError')
const { parseListQuery, buildMeta } = require('../../utils/queryHelper')

const getAccountByCode = async (code, session = null) => {
  const opts = session ? { session } : {}
  const acc = await ChartOfAccount.findOne({ code, isDeleted: false }, null, opts).lean()
  if (!acc)
    throw new ApiError(500, `Akun COA sistem dengan kode ${code} belum tersedia. Jalankan seedFinance terlebih dahulu.`)
  return acc
}

// ---- COA CRUD ----
const listCoa = async query => {
  const filter = { isDeleted: false }
  if (query.accountType)
    filter.accountType = query.accountType
  if (query.isActive !== undefined && query.isActive !== '')
    filter.isActive = query.isActive === 'true' || query.isActive === true

  return ChartOfAccount.find(filter).sort({ code: 1 }).lean()
}

const createCoa = async (payload, actor, context = {}) => {
  const existing = await ChartOfAccount.findOne({ code: payload.code, isDeleted: false }).lean()
  if (existing)
    throw new ApiError(409, `Kode COA "${payload.code}" sudah terdaftar`)

  const created = await ChartOfAccount.create({
    ...payload,
    parentId: payload.parentId || null,
    isSystem: false,
  })

  await auditLogService.record({
    userId: actor.id,
    action: 'CREATE',
    module: 'finance',
    entityType: 'ChartOfAccount',
    entityId: created._id,
    after: { code: created.code, name: created.name },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return created.toObject()
}

const updateCoa = async (id, payload, actor, context = {}) => {
  const acc = await ChartOfAccount.findOne({ _id: id, isDeleted: false })
  if (!acc)
    throw new ApiError(404, 'Akun COA tidak ditemukan')

  if (payload.name !== undefined)
    acc.name = payload.name
  if (payload.parentId !== undefined)
    acc.parentId = payload.parentId || null
  if (payload.isActive !== undefined)
    acc.isActive = payload.isActive

  await acc.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'UPDATE',
    module: 'finance',
    entityType: 'ChartOfAccount',
    entityId: acc._id,
    after: { code: acc.code, name: acc.name, isActive: acc.isActive },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return acc.toObject()
}

// ---- Double-Entry Journal Posting & Reversal ----
const postJournalEntry = async ({
  entryDate = new Date(),
  referenceType = 'manual',
  referenceId = null,
  reversedJournalId = null,
  projectId = null,
  description,
  lines = [],
  createdBy,
  session = null,
}) => {
  const cleanedLines = lines
    .map(l => ({
      accountId: l.accountId,
      debit: Math.round(Number(l.debit) || 0),
      credit: Math.round(Number(l.credit) || 0),
      memo: l.memo || '',
    }))
    .filter(l => l.debit > 0 || l.credit > 0)

  if (cleanedLines.length < 2)
    throw new ApiError(400, 'Jurnal minimal memiliki 2 baris (Debit & Kredit)')

  const totalDebit = cleanedLines.reduce((sum, l) => sum + l.debit, 0)
  const totalCredit = cleanedLines.reduce((sum, l) => sum + l.credit, 0)

  if (totalDebit <= 0 || totalDebit !== totalCredit)
    throw new ApiError(400, `Jurnal tidak balance: Total Debit (${totalDebit}) != Total Kredit (${totalCredit})`)

  const journalNumber = await docNumberGenerator.generate('JRN', 'finance', { session })
  const opts = session ? { session } : {}

  const targetDate = new Date(entryDate)
  const targetPeriod = targetDate.toISOString().slice(0, 7)
  const closedPeriod = await AccountingPeriod.findOne(
    { period: targetPeriod, status: 'closed', isDeleted: false },
    null,
    opts,
  ).lean()
  if (closedPeriod) {
    throw new ApiError(
      400,
      `Periode akuntansi ${targetPeriod} sudah ditutup (Tutup Buku). Transaksi pada periode ini terkunci.`,
    )
  }

  const [created] = await JournalEntry.create(
    [
      {
        journalNumber,
        entryDate: new Date(entryDate),
        referenceType,
        referenceId,
        reversedJournalId,
        projectId: projectId || null,
        description,
        lines: cleanedLines,
        totalDebit,
        totalCredit,
        status: 'posted',
        createdBy,
      },
    ],
    opts,
  )

  return created
}

const createReversalForReference = async ({ referenceType, referenceId, description, createdBy, session = null }) => {
  const opts = session ? { session } : {}
  const original = await JournalEntry.findOne(
    { referenceType, referenceId, status: 'posted' },
    null,
    opts,
  ).sort({ createdAt: -1 })

  if (!original)
    return null

  const reversedLines = original.lines.map(l => ({
    accountId: l.accountId,
    debit: l.credit,
    credit: l.debit,
    memo: `Reversal: ${l.memo || original.journalNumber}`,
  }))

  return postJournalEntry({
    referenceType: 'reversal',
    referenceId,
    reversedJournalId: original._id,
    projectId: original.projectId,
    description: description || `Jurnal Pembalik atas ${original.journalNumber}`,
    lines: reversedLines,
    createdBy,
    session,
  })
}

const listJournals = async query => {
  const { page, limit, skip, sort } = parseListQuery(query, ['createdAt', 'entryDate', 'journalNumber'])
  const filter = {}
  if (query.referenceType)
    filter.referenceType = query.referenceType
  if (query.projectId)
    filter.projectId = query.projectId

  const [items, total] = await Promise.all([
    JournalEntry.find(filter)
      .populate('lines.accountId', 'code name accountType')
      .populate('projectId', 'projectNumber name')
      .populate('createdBy', 'name')
      .populate('reversedJournalId', 'journalNumber')
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    JournalEntry.countDocuments(filter),
  ])

  return { items, meta: buildMeta({ page, limit, total }) }
}

const getJournalById = async id => {
  const j = await JournalEntry.findById(id)
    .populate('lines.accountId', 'code name accountType')
    .populate('projectId', 'projectNumber name')
    .populate('createdBy', 'name')
    .populate('reversedJournalId', 'journalNumber')
    .lean()
  if (!j)
    throw new ApiError(404, 'Jurnal tidak ditemukan')
  return j
}

module.exports = {
  getAccountByCode,
  listCoa,
  createCoa,
  updateCoa,
  postJournalEntry,
  createReversalForReference,
  listJournals,
  getJournalById,
}
