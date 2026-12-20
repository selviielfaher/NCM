const ExcelJS = require('exceljs')
const ChartOfAccount = require('./chartOfAccount.model')
const JournalEntry = require('./journalEntry.model')

const getCashAccounts = async () => {
  const allAssets = await ChartOfAccount.find({
    isDeleted: false,
    accountType: 'asset',
  })
    .select('_id code name')
    .lean()

  return allAssets.filter(
    a => a.code === '1101' || a.code === '1106' || /kas|bank/i.test(a.name || ''),
  )
}

const getDefaultRange = query => {
  const now = new Date()
  const year = now.getUTCFullYear()
  const month = String(now.getUTCMonth() + 1).padStart(2, '0')
  const startStr = query.startDate || `${year}-${month}-01`
  const endStr = query.endDate || now.toISOString().slice(0, 10)

  const start = new Date(startStr)
  start.setUTCHours(0, 0, 0, 0)
  const end = new Date(endStr)
  end.setUTCHours(23, 59, 59, 999)
  return { start, end, startStr, endStr }
}

const classifyCounterpartyActivity = (entry, counterAccounts) => {
  // Cek akun lawan transaksi
  const hasEquityOrLongTermDebt = counterAccounts.some(
    a => a.accountType === 'equity' || String(a.code || '').startsWith('3') || String(a.code || '').startsWith('22'),
  )
  if (hasEquityOrLongTermDebt || /dividen|modal/i.test(entry.description || ''))
    return 'financing'

  const hasFixedAsset = counterAccounts.some(
    a => a.accountType === 'asset' && (String(a.code || '').startsWith('13') || String(a.code || '').startsWith('14') || String(a.code || '').startsWith('15')),
  )
  if (hasFixedAsset || /aset tetap|investasi/i.test(entry.description || ''))
    return 'investing'

  return 'operating'
}

const categoryLabelForEntry = entry => {
  switch (entry.referenceType) {
    case 'payment_ar':
      return 'Penerimaan Pembayaran Pelanggan (AR)'
    case 'payment_ap':
      return 'Pembayaran Hutang Vendor / Subkon (AP)'
    case 'payroll':
      return 'Pembayaran Gaji & Tunjangan Karyawan'
    case 'commission':
      return 'Pembayaran Komisi Proyek'
    case 'expense':
      return 'Pembayaran Biaya / Reimburse Operasional'
    case 'cash_advance':
      return 'Pencairan Kasbon Karyawan'
    case 'cash_advance_settlement':
      return 'Pengembalian Sisa Kasbon'
    case 'petty_cash_expense':
      return 'Pengeluaran Kas Kecil (Petty Cash)'
    default: {
      const desc = entry.description || ''
      if (/setor pajak|ppn|pph/i.test(desc))
        return 'Setoran Pajak (PPN / PPh)'
      if (/dividen/i.test(desc))
        return 'Pembagian Dividen Pemegang Saham'
      if (/modal/i.test(desc))
        return 'Setoran Modal Pemegang Saham'
      return 'Transaksi Kas Lainnya'
    }
  }
}

const getCashFlowStatement = async (query = {}) => {
  const { start, end, startStr, endStr } = getDefaultRange(query)
  const cashAccounts = await getCashAccounts()
  const cashIdSet = new Set(cashAccounts.map(a => String(a._id)))
  const cashIds = cashAccounts.map(a => a._id)

  if (!cashIds.length) {
    return {
      period: { startDate: startStr, endDate: endStr },
      openingCashBalance: 0,
      closingCashBalance: 0,
      netCashChange: 0,
      summary: {
        operatingInflow: 0,
        operatingOutflow: 0,
        operatingNet: 0,
        investingNet: 0,
        financingNet: 0,
      },
      sections: { operating: [], investing: [], financing: [] },
      transactions: [],
      cashAccounts: [],
    }
  }

  const [openingAgg, periodJournals] = await Promise.all([
    JournalEntry.aggregate([
      { $match: { isDeleted: false, entryDate: { $lt: start } } },
      { $unwind: '$lines' },
      { $match: { 'lines.accountId': { $in: cashIds } } },
      {
        $group: {
          _id: null,
          totalDebit: { $sum: '$lines.debit' },
          totalCredit: { $sum: '$lines.credit' },
        },
      },
    ]),
    JournalEntry.find({
      isDeleted: false,
      entryDate: { $gte: start, $lte: end },
      'lines.accountId': { $in: cashIds },
    })
      .populate('lines.accountId', 'code name accountType')
      .sort({ entryDate: 1, createdAt: 1 })
      .lean(),
  ])

  const openingCashBalance = openingAgg.length
    ? Number(openingAgg[0].totalDebit || 0) - Number(openingAgg[0].totalCredit || 0)
    : 0

  const buckets = {
    operating: new Map(),
    investing: new Map(),
    financing: new Map(),
  }

  const transactions = []
  let operatingInflow = 0
  let operatingOutflow = 0
  let operatingNet = 0
  let investingNet = 0
  let financingNet = 0

  for (const j of periodJournals) {
    let cashDebit = 0
    let cashCredit = 0
    const counterAccounts = []

    for (const line of (j.lines || [])) {
      const acc = line.accountId
      if (!acc) continue
      if (cashIdSet.has(String(acc._id))) {
        cashDebit += Number(line.debit || 0)
        cashCredit += Number(line.credit || 0)
      } else {
        counterAccounts.push(acc)
      }
    }

    const netDelta = cashDebit - cashCredit
    // Abaikan transfer internal antar akun kas (misal Top-Up Petty Cash dari Bank -> netDelta === 0)
    if (netDelta === 0) continue

    const activity = classifyCounterpartyActivity(j, counterAccounts)
    const label = categoryLabelForEntry(j)

    const cur = buckets[activity].get(label) || { label, inflow: 0, outflow: 0, net: 0, count: 0 }
    if (netDelta > 0)
      cur.inflow += netDelta
    else
      cur.outflow += Math.abs(netDelta)
    cur.net += netDelta
    cur.count += 1
    buckets[activity].set(label, cur)

    if (activity === 'operating') {
      if (netDelta > 0) operatingInflow += netDelta
      else operatingOutflow += Math.abs(netDelta)
      operatingNet += netDelta
    } else if (activity === 'investing') {
      investingNet += netDelta
    } else {
      financingNet += netDelta
    }

    transactions.push({
      _id: j._id,
      journalNumber: j.journalNumber,
      entryDate: j.entryDate,
      referenceType: j.referenceType,
      activity,
      categoryLabel: label,
      description: j.description,
      inflow: netDelta > 0 ? netDelta : 0,
      outflow: netDelta < 0 ? Math.abs(netDelta) : 0,
      netDelta,
    })
  }

  const netCashChange = operatingNet + investingNet + financingNet
  const closingCashBalance = openingCashBalance + netCashChange

  return {
    period: { startDate: startStr, endDate: endStr },
    openingCashBalance,
    closingCashBalance,
    netCashChange,
    summary: {
      operatingInflow,
      operatingOutflow,
      operatingNet,
      investingNet,
      financingNet,
    },
    sections: {
      operating: Array.from(buckets.operating.values()),
      investing: Array.from(buckets.investing.values()),
      financing: Array.from(buckets.financing.values()),
    },
    transactions,
    cashAccounts,
  }
}

const formatDateId = value => {
  if (!value) return '-'
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(value))
}

const streamCashFlowExcel = async (res, report) => {
  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'NIRTARA Company Management'
  workbook.created = new Date()

  const sheet = workbook.addWorksheet('Laporan Arus Kas')
  sheet.columns = [
    { header: 'Aktivitas / Pos Arus Kas', key: 'label', width: 42 },
    { header: 'Kas Masuk (Inflow)', key: 'inflow', width: 20 },
    { header: 'Kas Keluar (Outflow)', key: 'outflow', width: 20 },
    { header: 'Arus Kas Bersih', key: 'net', width: 20 },
  ]

  const headerRow = sheet.getRow(1)
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } }
  headerRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4F46E5' } }

  sheet.addRow({ label: `Periode: ${report.period.startDate} s/d ${report.period.endDate}` }).font = { italic: true }
  sheet.addRow({ label: 'SALDO KAS AWAL PERIODE', net: report.openingCashBalance }).font = { bold: true }
  sheet.addRow({})

  const addSection = (title, rows, totalNet) => {
    sheet.addRow({ label: title }).font = { bold: true }
    if (!rows.length) {
      sheet.addRow({ label: '  (Tidak ada transaksi)', inflow: 0, outflow: 0, net: 0 })
    } else {
      for (const r of rows) {
        sheet.addRow({ label: `  ${r.label}`, inflow: r.inflow, outflow: r.outflow, net: r.net })
      }
    }
    sheet.addRow({ label: `Total ${title}`, net: totalNet }).font = { bold: true }
    sheet.addRow({})
  }

  addSection('Arus Kas dari Aktivitas Operasi', report.sections.operating, report.summary.operatingNet)
  addSection('Arus Kas dari Aktivitas Investasi', report.sections.investing, report.summary.investingNet)
  addSection('Arus Kas dari Aktivitas Pendanaan', report.sections.financing, report.summary.financingNet)

  sheet.addRow({ label: 'KENAIKAN / (PENURUNAN) KAS BERSIH', net: report.netCashChange }).font = { bold: true }
  sheet.addRow({ label: 'SALDO KAS AKHIR PERIODE', net: report.closingCashBalance }).font = { bold: true }

  // Sheet 2: Mutasi Detail
  const txSheet = workbook.addWorksheet('Detail Mutasi Kas')
  txSheet.columns = [
    { header: 'Tanggal', key: 'entryDate', width: 14 },
    { header: 'No. Jurnal', key: 'journalNumber', width: 18 },
    { header: 'Aktivitas', key: 'activity', width: 14 },
    { header: 'Kategori', key: 'categoryLabel', width: 32 },
    { header: 'Deskripsi', key: 'description', width: 42 },
    { header: 'Kas Masuk', key: 'inflow', width: 18 },
    { header: 'Kas Keluar', key: 'outflow', width: 18 },
  ]
  const txHeader = txSheet.getRow(1)
  txHeader.font = { bold: true, color: { argb: 'FFFFFFFF' } }
  txHeader.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F766E' } }

  for (const tx of report.transactions) {
    txSheet.addRow({
      entryDate: formatDateId(tx.entryDate),
      journalNumber: tx.journalNumber,
      activity: String(tx.activity || '').toUpperCase(),
      categoryLabel: tx.categoryLabel,
      description: tx.description,
      inflow: tx.inflow,
      outflow: tx.outflow,
    })
  }

  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  res.setHeader('Content-Disposition', `attachment; filename="arus-kas-${report.period.startDate}_${report.period.endDate}.xlsx"`)

  await workbook.xlsx.write(res)
  res.end()
}

module.exports = {
  getCashFlowStatement,
  streamCashFlowExcel,
}
