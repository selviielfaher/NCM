const PDFDocument = require('pdfkit')
const ExcelJS = require('exceljs')

const formatIdr = amount => `Rp ${new Intl.NumberFormat('id-ID').format(Math.round(Number(amount) || 0))}`

const formatDateId = value => {
  if (!value)
    return '-'
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(new Date(value))
}

const streamInvoicePdf = (res, inv) => {
  const safeName = `${inv.invoiceNumber.replace(/[/\\?%*:|"<>]/g, '-')}.pdf`
  res.setHeader('Content-Type', 'application/pdf')
  res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`)

  const doc = new PDFDocument({ size: 'A4', margin: 45 })
  doc.pipe(res)

  const client = inv.clientId || {}
  const project = inv.projectId || {}

  doc.fontSize(18).font('Helvetica-Bold').fillColor('#111827').text('NIRTARA', 45, 45)
  doc.fontSize(9).font('Helvetica').fillColor('#6B7280').text('NIRTARA Company Management — Tagihan Resmi (AR)', 45, 67)

  doc.fontSize(18).font('Helvetica-Bold').fillColor('#111827').text('INVOICE', 350, 45, { align: 'right', width: 200 })
  doc.fontSize(10).font('Helvetica').fillColor('#374151')
    .text(`No: ${inv.invoiceNumber}`, 350, 68, { align: 'right', width: 200 })
    .text(`Tanggal: ${formatDateId(inv.issueDate)}`, 350, 82, { align: 'right', width: 200 })
    .text(`Jatuh Tempo: ${formatDateId(inv.dueDate)}`, 350, 96, { align: 'right', width: 200 })

  doc.moveTo(45, 118).lineTo(550, 118).strokeColor('#D1D5DB').stroke()

  doc.fontSize(9).font('Helvetica-Bold').fillColor('#6B7280').text('DITAGIHKAN KEPADA:', 45, 130)
  doc.fontSize(11).font('Helvetica-Bold').fillColor('#111827').text(client.companyName || '-', 45, 144)
  doc.fontSize(9).font('Helvetica').fillColor('#374151')
    .text(client.billingAddress || '-', 45, 160, { width: 260 })
    .text(`NPWP: ${client.npwp || '-'}`, 45, 186)

  if (project.projectNumber) {
    doc.fontSize(9).font('Helvetica-Bold').fillColor('#6B7280').text('REFERENSI PROYEK:', 330, 130)
    doc.fontSize(9).font('Helvetica').fillColor('#374151')
      .text(`${project.projectNumber} — ${project.name}`, 330, 144, { width: 220 })
      .text(`No. PO Klien: ${project.clientPoNumber || '-'}`, 330, 170, { width: 220 })
  }

  let y = 215
  doc.rect(45, y, 505, 22).fill('#F3F4F6')
  doc.fillColor('#111827').font('Helvetica-Bold').fontSize(9)
    .text('No', 52, y + 6, { width: 25 })
    .text('Deskripsi', 80, y + 6, { width: 220 })
    .text('Qty', 305, y + 6, { width: 45, align: 'right' })
    .text('Harga Satuan', 355, y + 6, { width: 95, align: 'right' })
    .text('Total', 455, y + 6, { width: 90, align: 'right' })

  y += 28
  doc.font('Helvetica').fontSize(9).fillColor('#1F2937')

  for (let i = 0; i < (inv.items || []).length; i++) {
    const item = inv.items[i]
    doc.text(String(i + 1), 52, y, { width: 25 })
    doc.text(item.description, 80, y, { width: 220 })
    doc.text(String(item.qty), 305, y, { width: 45, align: 'right' })
    doc.text(formatIdr(item.unitPrice), 355, y, { width: 95, align: 'right' })
    doc.text(formatIdr(item.lineTotal), 455, y, { width: 90, align: 'right' })
    y += 22
    doc.moveTo(45, y - 4).lineTo(550, y - 4).strokeColor('#E5E7EB').stroke()
  }

  y += 12
  doc.text('Subtotal:', 335, y, { width: 115, align: 'right' }).text(formatIdr(inv.subtotal), 455, y, { width: 90, align: 'right' })
  y += 16
  if (inv.discountAmount > 0) {
    doc.text('Diskon:', 335, y, { width: 115, align: 'right' }).text(`- ${formatIdr(inv.discountAmount)}`, 455, y, { width: 90, align: 'right' })
    y += 16
  }
  doc.text(`PPN (${inv.taxPercent}%):`, 335, y, { width: 115, align: 'right' }).text(formatIdr(inv.taxAmount), 455, y, { width: 90, align: 'right' })
  y += 16
  if (inv.pph23Amount > 0) {
    doc.text(`Potongan PPh 23 (${inv.pph23Percent}%):`, 335, y, { width: 115, align: 'right' }).text(`- ${formatIdr(inv.pph23Amount)}`, 455, y, { width: 90, align: 'right' })
    y += 16
  }
  doc.font('Helvetica-Bold').fontSize(10)
    .text('GRAND TOTAL:', 335, y + 4, { width: 115, align: 'right' })
    .text(formatIdr(inv.grandTotal), 455, y + 4, { width: 90, align: 'right' })

  doc.end()
}

const streamPnlPdf = (res, rows, title = 'Laporan Perbandingan Laba Rugi Proyek') => {
  res.setHeader('Content-Type', 'application/pdf')
  res.setHeader('Content-Disposition', `attachment; filename="project-pnl-${Date.now()}.pdf"`)

  const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 36 })
  doc.pipe(res)

  doc.fontSize(16).font('Helvetica-Bold').fillColor('#111827').text('NIRTARA — ' + title, 36, 36)
  doc.fontSize(9).font('Helvetica').fillColor('#6B7280').text(`Dicetak pada: ${formatDateId(new Date())}`, 36, 56)

  let y = 82
  doc.rect(36, y, 770, 22).fill('#F3F4F6')
  doc.fillColor('#111827').font('Helvetica-Bold').fontSize(8.5)
    .text('Proyek', 42, y + 6, { width: 170 })
    .text('Revenue (Ex PPN)', 215, y + 6, { width: 95, align: 'right' })
    .text('HPP Material', 315, y + 6, { width: 85, align: 'right' })
    .text('HPP Subkon', 405, y + 6, { width: 85, align: 'right' })
    .text('Kasbon & Exp', 495, y + 6, { width: 85, align: 'right' })
    .text('Gross Profit', 585, y + 6, { width: 100, align: 'right' })
    .text('Margin %', 690, y + 6, { width: 55, align: 'right' })
    .text('Status', 750, y + 6, { width: 52, align: 'right' })

  y += 28
  doc.font('Helvetica').fontSize(8.5).fillColor('#1F2937')

  for (const r of rows) {
    if (y > 520) {
      doc.addPage()
      y = 40
    }
    doc.text(`${r.projectNumber} ${r.projectName}`.slice(0, 34), 42, y, { width: 170 })
    doc.text(formatIdr(r.revenueExTax), 215, y, { width: 95, align: 'right' })
    doc.text(formatIdr(r.hppMaterial), 315, y, { width: 85, align: 'right' })
    doc.text(formatIdr(r.hppSubcon), 405, y, { width: 85, align: 'right' })
    doc.text(formatIdr(r.cashAdvanceSettled + r.projectExpenses), 495, y, { width: 85, align: 'right' })
    doc.text(formatIdr(r.grossProfit), 585, y, { width: 100, align: 'right' })
    doc.text(`${r.marginPercent}%`, 690, y, { width: 55, align: 'right' })
    doc.text(r.status, 750, y, { width: 52, align: 'right' })
    y += 20
    doc.moveTo(36, y - 4).lineTo(806, y - 4).strokeColor('#E5E7EB').stroke()
  }

  doc.end()
}

const streamPnlExcel = async (res, rows) => {
  const workbook = new ExcelJS.Workbook()
  const sheet = workbook.addWorksheet('Project P&L')

  sheet.columns = [
    { header: 'No. Proyek', key: 'projectNumber', width: 18 },
    { header: 'Nama Proyek', key: 'projectName', width: 32 },
    { header: 'Klien', key: 'clientName', width: 24 },
    { header: 'Status', key: 'status', width: 14 },
    { header: 'Revenue (Ex PPN)', key: 'revenueExTax', width: 18 },
    { header: 'HPP Material', key: 'hppMaterial', width: 16 },
    { header: 'HPP Subkon', key: 'hppSubcon', width: 16 },
    { header: 'Kasbon Settled', key: 'cashAdvanceSettled', width: 16 },
    { header: 'Expenses', key: 'projectExpenses', width: 16 },
    { header: 'Total HPP & Biaya', key: 'totalCost', width: 18 },
    { header: 'Gross Profit', key: 'grossProfit', width: 18 },
    { header: 'Margin (%)', key: 'marginPercent', width: 12 },
  ]

  sheet.getRow(1).font = { bold: true }

  rows.forEach(r => {
    sheet.addRow(r)
  })

  // Format angka Rupiah & tambah baris TOTAL dengan formula SUM
  const lastDataRow = rows.length + 1
  const totalRowIdx = lastDataRow + 1
  if (rows.length > 0) {
    const totalRow = sheet.getRow(totalRowIdx)
    totalRow.getCell(1).value = 'TOTAL'
    totalRow.font = { bold: true }
    const sumCols = ['E', 'F', 'G', 'H', 'I', 'J', 'K']
    for (const col of sumCols) {
      totalRow.getCell(col).value = { formula: `SUM(${col}2:${col}${lastDataRow})` }
    }
  }

  const currencyCols = [5, 6, 7, 8, 9, 10, 11]
  for (let r = 2; r <= totalRowIdx; r++) {
    for (const c of currencyCols)
      sheet.getRow(r).getCell(c).numFmt = '#,##0'
  }

  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  res.setHeader('Content-Disposition', `attachment; filename="project-pnl-${Date.now()}.xlsx"`)
  await workbook.xlsx.write(res)
  res.end()
}

module.exports = {
  streamInvoicePdf,
  streamPnlPdf,
  streamPnlExcel,
}
