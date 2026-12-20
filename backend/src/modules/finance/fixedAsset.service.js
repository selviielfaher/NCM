const FixedAsset = require('./fixedAsset.model')
const ChartOfAccount = require('./chartOfAccount.model')
const coaJournalService = require('./coaJournal.service')
const auditLogService = require('../core/auditLog.service')
const docNumberGenerator = require('../../utils/docNumberGenerator')
const { runInTransaction } = require('../../utils/transactionHelper')
const ApiError = require('../../utils/apiError')

const ASSET_CATEGORY_LABELS = {
  it_equipment: 'Perangkat IT & Komputer',
  vehicle: 'Kendaraan Operasional',
  machinery_tools: 'Alat Kerja & Mesin',
  furniture: 'Furnitur & Perlengkapan Kantor',
  building: 'Bangunan & Renovasi',
  other: 'Aset Lainnya',
}

const listAssets = async (query = {}) => {
  const filter = { isDeleted: false }
  if (query.status)
    filter.status = query.status
  if (query.category)
    filter.category = query.category

  const items = await FixedAsset.find(filter)
    .populate('createdBy', 'name')
    .sort({ acquisitionDate: -1, createdAt: -1 })
    .lean()

  const activeOrDepreciated = items.filter(a => a.status !== 'disposed')
  const totalAcquisitionCost = activeOrDepreciated.reduce((s, a) => s + Number(a.acquisitionCost || 0), 0)
  const totalAccumulatedDepreciation = activeOrDepreciated.reduce((s, a) => s + Number(a.accumulatedDepreciation || 0), 0)
  const totalBookValue = activeOrDepreciated.reduce((s, a) => s + Number(a.bookValue || 0), 0)

  const enriched = items.map(a => {
    const depreciable = Math.max(0, Number(a.acquisitionCost || 0) - Number(a.salvageValue || 0))
    const monthlyDepreciation = Math.round(depreciable / Math.max(1, Number(a.usefulLifeMonths || 1)))
    return {
      ...a,
      categoryLabel: ASSET_CATEGORY_LABELS[a.category] || a.category,
      monthlyDepreciation,
    }
  })

  return {
    summary: {
      totalAcquisitionCost,
      totalAccumulatedDepreciation,
      totalBookValue,
      activeCount: items.filter(a => a.status === 'active').length,
    },
    items: enriched,
  }
}

const createAsset = async (payload, actor, context = {}) => {
  const acquisitionCost = Number(payload.acquisitionCost)
  const salvageValue = Number(payload.salvageValue || 0)
  if (salvageValue >= acquisitionCost)
    throw new ApiError(400, 'Nilai residu tidak boleh melebihi atau sama dengan nilai perolehan')

  const assetCode = await docNumberGenerator.generate('AST', 'finance')

  const created = await runInTransaction(async session => {
    const opts = session ? { session } : {}
    const [doc] = await FixedAsset.create(
      [
        {
          assetCode,
          name: payload.name,
          category: payload.category || 'it_equipment',
          acquisitionDate: payload.acquisitionDate ? new Date(payload.acquisitionDate) : new Date(),
          acquisitionCost,
          salvageValue,
          usefulLifeMonths: Number(payload.usefulLifeMonths),
          depreciationMethod: 'straight_line',
          accumulatedDepreciation: 0,
          bookValue: acquisitionCost,
          status: 'active',
          assignedTo: payload.assignedTo || '',
          notes: payload.notes || '',
          createdBy: actor.id,
        },
      ],
      opts,
    )

    if (payload.recordAcquisitionJournal !== false) {
      const assetAcc = await coaJournalService.getAccountByCode('1301', session)
      const payAcc = payload.paymentAccountId
        ? await ChartOfAccount.findById(payload.paymentAccountId, null, opts).lean()
        : await coaJournalService.getAccountByCode('1101', session)

      if (!payAcc)
        throw new ApiError(404, 'Akun sumber pembayaran aset tidak ditemukan')

      await coaJournalService.postJournalEntry({
        entryDate: doc.acquisitionDate,
        referenceType: 'manual',
        referenceId: doc._id,
        description: `Perolehan Aset Tetap ${assetCode}: ${doc.name}`,
        lines: [
          { accountId: assetAcc._id, debit: acquisitionCost, credit: 0, memo: `Perolehan ${assetCode}` },
          { accountId: payAcc._id, debit: 0, credit: acquisitionCost, memo: `Pembayaran aset ${assetCode}` },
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
    entityType: 'FixedAsset',
    entityId: created._id,
    after: { assetCode, name: created.name, acquisitionCost },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return created
}

const runMonthlyDepreciation = async ({ period }, actor, context = {}) => {
  if (!/^\d{4}-\d{2}$/.test(String(period || '')))
    throw new ApiError(400, 'Format periode penyusutan harus YYYY-MM')

  const [yr, mo] = period.split('-').map(Number)
  const periodEnd = new Date(Date.UTC(yr, mo, 0, 23, 59, 59, 999))

  const result = await runInTransaction(async session => {
    const opts = session ? { session } : {}
    const assets = await FixedAsset.find(
      {
        isDeleted: false,
        status: 'active',
        acquisitionDate: { $lte: periodEnd },
        lastDepreciatedPeriod: { $ne: period },
      },
      null,
      opts,
    )

    const itemsToDepreciate = []
    let totalDepreciation = 0

    for (const asset of assets) {
      const alreadyPosted = (asset.depreciationHistory || []).some(h => h.period === period)
      if (alreadyPosted) continue

      const remaining = Math.max(0, Number(asset.bookValue || 0) - Number(asset.salvageValue || 0))
      if (remaining <= 0) {
        asset.status = 'fully_depreciated'
        await asset.save(opts)
        continue
      }

      const depreciableTotal = Math.max(0, Number(asset.acquisitionCost) - Number(asset.salvageValue || 0))
      const monthlyRate = Math.round(depreciableTotal / Math.max(1, Number(asset.usefulLifeMonths)))
      const amount = Math.min(monthlyRate, remaining)
      if (amount <= 0) continue

      itemsToDepreciate.push({ asset, amount })
      totalDepreciation += amount
    }

    if (!itemsToDepreciate.length || totalDepreciation <= 0) {
      return { period, processedCount: 0, totalDepreciation: 0, journalNumber: null }
    }

    const [deprExpAcc, accumDeprAcc] = await Promise.all([
      coaJournalService.getAccountByCode('6105', session),
      coaJournalService.getAccountByCode('1302', session),
    ])

    const journal = await coaJournalService.postJournalEntry({
      entryDate: periodEnd,
      referenceType: 'manual',
      description: `Penyusutan Aset Tetap Periode ${period} (${itemsToDepreciate.length} aset)`,
      lines: [
        { accountId: deprExpAcc._id, debit: totalDepreciation, credit: 0, memo: `Beban penyusutan ${period}` },
        { accountId: accumDeprAcc._id, debit: 0, credit: totalDepreciation, memo: `Akumulasi penyusutan ${period}` },
      ],
      createdBy: actor.id,
      session,
    })

    for (const { asset, amount } of itemsToDepreciate) {
      asset.accumulatedDepreciation = Number(asset.accumulatedDepreciation || 0) + amount
      asset.bookValue = Math.max(0, Number(asset.acquisitionCost) - asset.accumulatedDepreciation)
      asset.lastDepreciatedPeriod = period
      asset.depreciationHistory.push({
        period,
        amount,
        journalEntryId: journal._id,
        postedAt: new Date(),
      })
      if (asset.bookValue <= Number(asset.salvageValue || 0))
        asset.status = 'fully_depreciated'
      await asset.save(opts)
    }

    return {
      period,
      processedCount: itemsToDepreciate.length,
      totalDepreciation,
      journalNumber: journal.journalNumber,
    }
  })

  if (result.processedCount > 0) {
    await auditLogService.record({
      userId: actor.id,
      action: 'CREATE',
      module: 'finance',
      entityType: 'FixedAssetDepreciation',
      entityId: null,
      after: result,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
    })
  }

  return result
}

const disposeAsset = async (id, { disposalAmount = 0, bankAccountId = null, notes = '' }, actor, context = {}) => {
  const updated = await runInTransaction(async session => {
    const opts = session ? { session } : {}
    const asset = await FixedAsset.findOne({ _id: id, isDeleted: false }, null, opts)
    if (!asset)
      throw new ApiError(404, 'Aset tetap tidak ditemukan')
    if (asset.status === 'disposed')
      throw new ApiError(400, 'Aset sudah berstatus disposed')

    const saleProceeds = Number(disposalAmount || 0)
    if (saleProceeds > 0) {
      const bankAcc = bankAccountId
        ? await ChartOfAccount.findById(bankAccountId, null, opts).lean()
        : await coaJournalService.getAccountByCode('1101', session)
      const [assetAcc, accumAcc, revAcc, expAcc] = await Promise.all([
        coaJournalService.getAccountByCode('1301', session),
        coaJournalService.getAccountByCode('1302', session),
        coaJournalService.getAccountByCode('4101', session),
        coaJournalService.getAccountByCode('6103', session),
      ])

      const lines = [
        { accountId: bankAcc._id, debit: saleProceeds, credit: 0, memo: `Penjualan aset ${asset.assetCode}` },
        { accountId: assetAcc._id, debit: 0, credit: asset.acquisitionCost, memo: `Pelepasan aset ${asset.assetCode}` },
      ]
      if (asset.accumulatedDepreciation > 0) {
        lines.push({
          accountId: accumAcc._id,
          debit: asset.accumulatedDepreciation,
          credit: 0,
          memo: `Hapus akumulasi penyusutan ${asset.assetCode}`,
        })
      }

      const gainOrLoss = saleProceeds - asset.bookValue
      if (gainOrLoss > 0) {
        lines.push({ accountId: revAcc._id, debit: 0, credit: gainOrLoss, memo: `Laba pelepasan aset ${asset.assetCode}` })
      } else if (gainOrLoss < 0) {
        lines.push({ accountId: expAcc._id, debit: Math.abs(gainOrLoss), credit: 0, memo: `Rugi pelepasan aset ${asset.assetCode}` })
      }

      await coaJournalService.postJournalEntry({
        entryDate: new Date(),
        referenceType: 'manual',
        referenceId: asset._id,
        description: `Pelepasan / Penjualan Aset ${asset.assetCode}: ${asset.name}`,
        lines,
        createdBy: actor.id,
        session,
      })
    }

    asset.status = 'disposed'
    if (notes) asset.notes = `${asset.notes ? `${asset.notes} | ` : ''}Disposed: ${notes}`
    await asset.save(opts)
    return asset.toObject()
  })

  await auditLogService.record({
    userId: actor.id,
    action: 'UPDATE',
    module: 'finance',
    entityType: 'FixedAssetDispose',
    entityId: updated._id,
    after: { status: 'disposed', disposalAmount },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  })

  return updated
}

module.exports = {
  listAssets,
  createAsset,
  runMonthlyDepreciation,
  disposeAsset,
}
