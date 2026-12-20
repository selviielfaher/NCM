const BankAccount = require('./bankAccount.model')
const ChartOfAccount = require('./chartOfAccount.model')
const JournalEntry = require('./journalEntry.model')
const coaJournalService = require('./coaJournal.service')
const auditLogService = require('../core/auditLog.service')
const { runInTransaction } = require('../../utils/transactionHelper')
const ApiError = require('../../utils/apiError')

const generateNextCashCoaCode = async (session = null) => {
  const opts = session ? { session } : {}
  const existing = await ChartOfAccount.find({ code: /^11\d{2}$/, isDeleted: false }, null, opts)
    .select('code')
    .lean()
  const used = new Set(existing.map(a => a.code))
  for (let codeNum = 1110; codeNum <= 1199; codeNum++) {
    const candidate = String(codeNum)
    if (!used.has(candidate)) return candidate
  }
  return `11${Date.now().toString().slice(-3)}`
}

const syncDefaultBankAccountsIfEmpty = async actor => {
  const count = await BankAccount.countDocuments({ isDeleted: false })
  if (count > 0) return

  const [mainBank, pettyCash] = await Promise.all([
    ChartOfAccount.findOne({ code: '1101', isDeleted: false }).lean(),
    ChartOfAccount.findOne({ code: '1106', isDeleted: false }).lean(),
  ])

  const docs = []
  if (mainBank) {
    docs.push({
      bankName: 'Kas & Bank Utama',
      accountNumber: '-',
      accountHolder: 'PT NIRTARA',
      accountKind: 'bank',
      coaAccountId: mainBank._id,
      isDefault: true,
      isActive: true,
      notes: 'Rekening default sistem (COA 1101)',
      createdBy: actor.id,
    })
  }
  if (pettyCash) {
    docs.push({
      bankName: 'Kas Kecil (Petty Cash)',
      accountNumber: '-',
      accountHolder: 'PT NIRTARA',
      accountKind: 'cash',
      coaAccountId: pettyCash._id,
      isDefault: false,
      isActive: true,
      notes: 'Kas kecil operasional (COA 1106)',
      createdBy: actor.id,
    })
  }
  if (docs.length)
    await BankAccount.insertMany(docs)
}

const listBankAccounts = async actor => {
  await syncDefaultBankAccountsIfEmpty(actor)

  const accounts = await BankAccount.find({ isDeleted: false })
    .populate('coaAccountId', 'code name accountType')
    .sort({ isDefault: -1, createdAt: 1 })
    .lean()

  const coaIds = accounts.map(a => a.coaAccountId?._id).filter(Boolean)

  const [balanceAgg, transfers] = await Promise.all([
    coaIds.length
      ? JournalEntry.aggregate([
          { $match: { isDeleted: false } },
          { $unwind: '$lines' },
          { $match: { 'lines.accountId': { $in: coaIds } } },
          {
            $group: {
              _id: '$lines.accountId',
              totalDebit: { $sum: '$lines.debit' },
              totalCredit: { $sum: '$lines.credit' },
            },
          },
        ])
      : Promise.resolve([]),
    JournalEntry.find({ isDeleted: false, referenceType: 'bank_transfer' })
      .populate('lines.accountId', 'code name')
      .populate('createdBy', 'name')
      .sort({ entryDate: -1, createdAt: -1 })
      .limit(50)
      .lean(),
  ])

  const balanceMap = new Map()
  for (const row of balanceAgg) {
    balanceMap.set(String(row._id), Number(row.totalDebit || 0) - Number(row.totalCredit || 0))
  }

  const items = accounts.map(acc => ({
    ...acc,
    balance: balanceMap.get(String(acc.coaAccountId?._id)) || 0,
  }))

  const totalBalance = items.filter(i => i.isActive).reduce((s, i) => s + i.balance, 0)
  const activeCount = items.filter(i => i.isActive).length

  return {
    summary: {
      totalBalance,
      activeCount,
      transferCount: transfers.length,
    },
    items,
    transfers,
  }
}

const createBankAccount = async (payload, actor, context = {}) => {
  const created = await runInTransaction(async session => {
    const opts = session ? { session } : {}

    let coaId = payload.coaAccountId || null
    if (!coaId) {
      const code = payload.coaCode || await generateNextCashCoaCode(session)
      const coaName = payload.accountKind === 'cash'
        ? `Kas — ${payload.bankName}`
        : `Bank ${payload.bankName}${payload.accountNumber ? ` (${payload.accountNumber})` : ''}`

      const [newCoa] = await ChartOfAccount.create(
        [
          {
            code,
            name: coaName,
            accountType: 'asset',
            normalBalance: 'debit',
            isSystem: false,
          },
        ],
        opts,
      )
      coaId = newCoa._id
    }

    if (payload.isDefault) {
      await BankAccount.updateMany({ isDeleted: false }, { $set: { isDefault: false } }, opts)
    }

    const [doc] = await BankAccount.create(
      [
        {
          bankName: payload.bankName,
          accountNumber: payload.accountNumber || '',
          accountHolder: payload.accountHolder || '',
          accountKind: payload.accountKind || 'bank',
          coaAccountId: coaId,
          isDefault: Boolean(payload.isDefault),
          isActive: true,
          notes: payload.notes || '',
          createdBy: actor.id,
        },
      ],
      opts,
    )

    const openingBalance = Number(payload.openingBalance || 0)
    if (openingBalance > 0) {
      const equityAcc = await coaJournalService.getAccountByCode('3101', session)
      await coaJournalService.postJournalEntry({
        entryDate: new Date(),
        referenceType: 'manual',
        referenceId: doc._id,
        description: `Saldo Awal Rekening ${payload.bankName} (${payload.accountNumber || '-'})`,
        lines: [
          { accountId: coaId, debit: openingBalance, credit: 0, memo: 'Saldo awal rekening' },
          { accountId: equityAcc._id, debit: 0, credit: openingBalance, memo: 'Ekuitas saldo awal' },
        ],
        createdBy: actor.id,
        session,
      })
    }

    return doc.toObject()
  })

  await auditLogService.record({
    userId: actor.id,
    action: 'CREATE',
    module: 'finance',
    entityType: 'BankAccount',
    entityId: created._id,
    after: { bankName: created.bankName, accountNumber: created.accountNumber },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return BankAccount.findById(created._id).populate('coaAccountId', 'code name').lean()
}

const updateBankAccount = async (id, payload, actor, context = {}) => {
  const acc = await BankAccount.findOne({ _id: id, isDeleted: false })
  if (!acc)
    throw new ApiError(404, 'Rekening bank/kas tidak ditemukan')

  if (payload.isDefault) {
    await BankAccount.updateMany({ _id: { $ne: id }, isDeleted: false }, { $set: { isDefault: false } })
  }

  Object.assign(acc, payload)
  await acc.save()

  await auditLogService.record({
    userId: actor.id,
    action: 'UPDATE',
    module: 'finance',
    entityType: 'BankAccount',
    entityId: acc._id,
    after: { bankName: acc.bankName, isActive: acc.isActive, isDefault: acc.isDefault },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return BankAccount.findById(acc._id).populate('coaAccountId', 'code name').lean()
}

const transferFunds = async (payload, actor, context = {}) => {
  if (String(payload.fromAccountId) === String(payload.toAccountId))
    throw new ApiError(400, 'Rekening sumber dan rekening tujuan tidak boleh sama')

  const amount = Number(payload.amount || 0)
  const adminFee = Number(payload.adminFee || 0)
  if (amount <= 0)
    throw new ApiError(400, 'Nominal transfer harus lebih dari 0')

  const journal = await runInTransaction(async session => {
    const opts = session ? { session } : {}
    const [fromAcc, toAcc] = await Promise.all([
      BankAccount.findOne({ _id: payload.fromAccountId, isDeleted: false, isActive: true }, null, opts).populate('coaAccountId', 'code name').lean(),
      BankAccount.findOne({ _id: payload.toAccountId, isDeleted: false, isActive: true }, null, opts).populate('coaAccountId', 'code name').lean(),
    ])

    if (!fromAcc || !toAcc)
      throw new ApiError(404, 'Rekening sumber atau tujuan tidak ditemukan / tidak aktif')

    const lines = [
      {
        accountId: toAcc.coaAccountId._id,
        debit: amount,
        credit: 0,
        memo: `Terima transfer dari ${fromAcc.bankName}`,
      },
      {
        accountId: fromAcc.coaAccountId._id,
        debit: 0,
        credit: amount + adminFee,
        memo: `Transfer ke ${toAcc.bankName}`,
      },
    ]

    if (adminFee > 0) {
      const opexAcc = await coaJournalService.getAccountByCode('6103', session)
      lines.push({
        accountId: opexAcc._id,
        debit: adminFee,
        credit: 0,
        memo: `Biaya admin transfer ${fromAcc.bankName} -> ${toAcc.bankName}`,
      })
    }

    return coaJournalService.postJournalEntry({
      entryDate: payload.transferDate ? new Date(payload.transferDate) : new Date(),
      referenceType: 'bank_transfer',
      referenceId: fromAcc._id,
      description: payload.notes
        ? `Transfer ${fromAcc.bankName} → ${toAcc.bankName}: ${payload.notes}`
        : `Transfer Antar Kas/Bank: ${fromAcc.bankName} → ${toAcc.bankName}`,
      lines,
      createdBy: actor.id,
      session,
    })
  })

  await auditLogService.record({
    userId: actor.id,
    action: 'CREATE',
    module: 'finance',
    entityType: 'BankTransfer',
    entityId: journal._id,
    after: { journalNumber: journal.journalNumber, amount, adminFee },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return journal
}

module.exports = {
  listBankAccounts,
  createBankAccount,
  updateBankAccount,
  transferFunds,
}
