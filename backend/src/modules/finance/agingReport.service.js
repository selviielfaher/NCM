const ExcelJS = require('exceljs')
const Invoice = require('./invoice.model')
const VendorBill = require('./vendorBill.model')

const BUCKET_KEYS = ['current', '1_30', '31_60', '61_90', 'over_90']

const BUCKET_LABELS = {
  current: 'Belum Jatuh Tempo',
  '1_30': '1–30 Hari',
  '31_60': '31–60 Hari',
  '61_90': '61–90 Hari',
  over_90: '> 90 Hari',
}

const toUtcDayStart = dateVal => {
  const d = new Date(dateVal)
  d.setUTCHours(0, 0, 0, 0)
  return d
}

const classifyAging = (dueDate, asOfStart) => {
  const dueStart = toUtcDayStart(dueDate)
  const daysOverdue = Math.floor((asOfStart - dueStart) / 86400000)
  let bucket = 'current'
  if (daysOverdue > 90)
    bucket = 'over_90'
  else if (daysOverdue > 60)
    bucket = '61_90'
  else if (daysOverdue > 30)
    bucket = '31_60'
  else if (daysOverdue > 0)
    bucket = '1_30'

  const isOverdue = daysOverdue > 0
  const isDueSoon = daysOverdue <= 0 && daysOverdue >= -7

  return { daysOverdue, bucket, bucketLabel: BUCKET_LABELS[bucket], isOverdue, isDueSoon }
}

const emptySummary = () => ({
  totalOutstanding: 0,
  overdueTotal: 0,
  overdueCount: 0,
  dueSoonTotal: 0,
  dueSoonCount: 0,
  buckets: {
    current: 0,
    '1_30': 0,
    '31_60': 0,
    '61_90': 0,
    over_90: 0,
  },
})

const summarizeRows = rows => {
  const summary = emptySummary()
  for (const r of rows) {
    summary.totalOutstanding += r.outstandingAmount
    summary.buckets[r.bucket] += r.outstandingAmount
    if (r.isOverdue) {
      summary.overdueTotal += r.outstandingAmount
      summary.overdueCount += 1
    } else if (r.isDueSoon) {
      summary.dueSoonTotal += r.outstandingAmount
      summary.dueSoonCount += 1
    }
  }
  return summary
}

const getAgingReport = async (query = {}) => {
  const asOfDate = query.asOfDate ? new Date(query.asOfDate) : new Date()
  const asOfStart = toUtcDayStart(asOfDate)

  const [invoices, bills] = await Promise.all([
    Invoice.find({
      isDeleted: false,
      status: { $in: ['sent', 'partially_paid', 'overdue'] },
    })
      .populate('clientId', 'companyName picName picPhone picEmail')
      .populate('projectId', 'projectNumber name')
      .sort({ dueDate: 1 })
      .lean(),
    VendorBill.find({
      isDeleted: false,
      status: { $in: ['approved', 'partially_paid', 'overdue'] },
    })
      .populate('supplierId', 'name phone email')
      .populate('projectId', 'projectNumber name')
      .sort({ dueDate: 1 })
      .lean(),
  ])

  const arItems = []
  for (const inv of invoices) {
    const outstandingAmount = Math.max(0, Number(inv.grandTotal || 0) - Number(inv.paidAmount || 0))
    if (outstandingAmount <= 0) continue
    const aging = classifyAging(inv.dueDate, asOfStart)
    arItems.push({
      _id: inv._id,
      type: 'AR',
      docNumber: inv.invoiceNumber,
      partyName: inv.clientId?.companyName || '-',
      partyContact: inv.clientId?.picPhone || inv.clientId?.picEmail || '',
      projectLabel: inv.projectId ? `${inv.projectId.projectNumber} — ${inv.projectId.name}` : '-',
      issueDate: inv.issueDate,
      dueDate: inv.dueDate,
      grandTotal: Number(inv.grandTotal || 0),
      paidAmount: Number(inv.paidAmount || 0),
      outstandingAmount,
      status: inv.status,
      ...aging,
    })
  }

  const apItems = []
  for (const bill of bills) {
    const outstandingAmount = Math.max(0, Number(bill.grandTotal || 0) - Number(bill.paidAmount || 0))
    if (outstandingAmount <= 0) continue
    const aging = classifyAging(bill.dueDate, asOfStart)
    apItems.push({
      _id: bill._id,
      type: 'AP',
      docNumber: bill.billNumber,
      partyName: bill.supplierId?.name || '-',
      partyContact: bill.supplierId?.phone || bill.supplierId?.email || '',
      projectLabel: bill.projectId ? `${bill.projectId.projectNumber} — ${bill.projectId.name}` : '-',
      issueDate: bill.billDate,
      dueDate: bill.dueDate,
      grandTotal: Number(bill.grandTotal || 0),
      paidAmount: Number(bill.paidAmount || 0),
      outstandingAmount,
      status: bill.status,
      ...aging,
    })
  }

  const arSummary = summarizeRows(arItems)
  const apSummary = summarizeRows(apItems)

  const reminders = [...arItems, ...apItems]
    .filter(item => item.isOverdue || item.isDueSoon)
    .sort((a, b) => b.daysOverdue - a.daysOverdue)

  return {
    asOfDate: asOfStart,
    bucketKeys: BUCKET_KEYS,
    bucketLabels: BUCKET_LABELS,
    arSummary,
    apSummary,
    reminders,
    arItems,
    apItems,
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

const appendAgingSheet = (workbook, title, partyHeader, rows) => {
  const sheet = workbook.addWorksheet(title)
  sheet.columns = [
    { header: 'No. Dokumen', key: 'docNumber', width: 18 },
    { header: partyHeader, key: 'partyName', width: 28 },
    { header: 'Proyek', key: 'projectLabel', width: 28 },
    { header: 'Tgl Terbit', key: 'issueDate', width: 14 },
    { header: 'Jatuh Tempo', key: 'dueDate', width: 14 },
    { header: 'Hari Lewat', key: 'daysOverdue', width: 12 },
    { header: 'Kategori Umur', key: 'bucketLabel', width: 20 },
    { header: 'Total Tagihan', key: 'grandTotal', width: 18 },
    { header: 'Terbayar', key: 'paidAmount', width: 18 },
    { header: 'Sisa Tagihan', key: 'outstandingAmount', width: 18 },
  ]

  const headerRow = sheet.getRow(1)
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } }
  headerRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4F46E5' } }

  for (const r of rows) {
    sheet.addRow({
      docNumber: r.docNumber,
      partyName: r.partyName,
      projectLabel: r.projectLabel,
      issueDate: formatDateId(r.issueDate),
      dueDate: formatDateId(r.dueDate),
      daysOverdue: r.daysOverdue > 0 ? `${r.daysOverdue} hari` : r.daysOverdue === 0 ? 'Hari ini' : `${Math.abs(r.daysOverdue)} hari lagi`,
      bucketLabel: r.bucketLabel,
      grandTotal: r.grandTotal,
      paidAmount: r.paidAmount,
      outstandingAmount: r.outstandingAmount,
    })
  }
}

const streamAgingExcel = async (res, report) => {
  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'NIRTARA Company Management'
  workbook.created = new Date()

  appendAgingSheet(workbook, 'Aging Piutang (AR)', 'Klien', report.arItems)
  appendAgingSheet(workbook, 'Aging Hutang (AP)', 'Supplier / Vendor', report.apItems)

  const stamp = new Date(report.asOfDate).toISOString().slice(0, 10)
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  res.setHeader('Content-Disposition', `attachment; filename="aging-ar-ap-${stamp}.xlsx"`)

  await workbook.xlsx.write(res)
  res.end()
}

module.exports = {
  getAgingReport,
  streamAgingExcel,
}
