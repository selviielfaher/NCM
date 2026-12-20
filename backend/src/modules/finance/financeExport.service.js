const PDFDocument = require('pdfkit')
const ExcelJS = require('exceljs')
const QRCode = require('qrcode')

const formatIdr = amount => `Rp ${new Intl.NumberFormat('id-ID').format(Math.round(Number(amount) || 0))}`

const formatCommaNumber = amount => new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 0,
}).format(Math.round(Number(amount) || 0))

const formatDateId = value => {
  if (!value)
    return '-'
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(new Date(value))
}

const formatDayDateDmy = value => {
  const d = value ? new Date(value) : new Date()
  const days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu']
  const dayName = days[d.getDay()]
  const dd = String(d.getDate()).padStart(2, '0')
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const yyyy = d.getFullYear()
  return `${dayName}, ${dd}-${mm}-${yyyy}`
}

const terbilangCore = num => {
  const n = Math.floor(Math.abs(Number(num) || 0))
  const satuan = ['', 'Satu', 'Dua', 'Tiga', 'Empat', 'Lima', 'Enam', 'Tujuh', 'Delapan', 'Sembilan', 'Sepuluh', 'Sebelas']
  if (n < 12)
    return satuan[n]
  if (n < 20)
    return `${satuan[n - 10]} Belas`
  if (n < 100)
    return `${satuan[Math.floor(n / 10)]}Puluh${n % 10 ? ` ${satuan[n % 10]}` : ''}`
  if (n < 200)
    return `Seratus${n % 100 ? ` ${terbilangCore(n - 100)}` : ''}`
  if (n < 1000)
    return `${satuan[Math.floor(n / 100)]}Ratus${n % 100 ? ` ${terbilangCore(n % 100)}` : ''}`
  if (n < 2000)
    return `Seribu${n % 1000 ? ` ${terbilangCore(n - 1000)}` : ''}`
  if (n < 1000000)
    return `${terbilangCore(Math.floor(n / 1000))} Ribu${n % 1000 ? ` ${terbilangCore(n % 1000)}` : ''}`
  if (n < 1000000000)
    return `${terbilangCore(Math.floor(n / 1000000))} Juta${n % 1000000 ? ` ${terbilangCore(n % 1000000)}` : ''}`
  if (n < 1000000000000)
    return `${terbilangCore(Math.floor(n / 1000000000))} Miliar${n % 1000000000 ? ` ${terbilangCore(n % 1000000000)}` : ''}`
  return `${terbilangCore(Math.floor(n / 1000000000000))} Triliun${n % 1000000000000 ? ` ${terbilangCore(n % 1000000000000)}` : ''}`
}

const formatTerbilang = amount => {
  const n = Math.round(Number(amount) || 0)
  if (n <= 0)
    return '# Nol Rupiah #'
  return `# ${terbilangCore(n).replace(/\s+/g, ' ').trim()} Rupiah #`
}

const streamInvoicePdf = async (res, inv) => {
  const isDraft = inv.status === 'draft'
  const safeName = `${inv.invoiceNumber.replace(/[/\\?%*:|"<>]/g, '-')}.pdf`
  res.setHeader('Content-Type', 'application/pdf')
  res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`)

  const qrPayload = JSON.stringify({
    doc: isDraft ? 'PROFORMA_INVOICE' : 'INVOICE',
    number: inv.invoiceNumber,
    total: inv.grandTotal,
    client: inv.clientId?.companyName || '',
  })
  const qrBuffer = await QRCode.toBuffer(qrPayload, { width: 120, margin: 1 })

  const doc = new PDFDocument({ size: 'A4', margin: 36 })
  doc.pipe(res)

  const client = inv.clientId || {}
  const project = inv.projectId || {}
  const milestone = inv.milestoneId || {}
  const signerName = 'Sony Nirwanto'
  const dateLabel = formatDayDateDmy(inv.issueDate || new Date())
  const dpp = Math.max(0, Number(inv.subtotal || 0) - Number(inv.discountAmount || 0))
  const contractValue = Number(project.contractValue || 0) || dpp
  const pctLabel = contractValue > 0 ? `${((dpp / contractValue) * 100).toFixed(2)} %` : '100.00 %'
  const terbilangText = formatTerbilang(inv.grandTotal)

  // =========================================================================
  // BAGIAN ATAS: PROFORMA INVOICE / INVOICE
  // =========================================================================
  const invTitle = isDraft ? 'PROFORMA INVOICE' : 'INVOICE'
  doc.fontSize(15).font('Helvetica').fillColor('#111827')
    .text(invTitle, 170, 28, { width: 255, align: 'center' })
  doc.moveTo(215, 48).lineTo(380, 48).strokeColor('#374151').lineWidth(0.8).stroke()
  doc.fontSize(9).font('Helvetica').fillColor('#111827')
    .text(dateLabel, 170, 52, { width: 255, align: 'center' })

  // Nomor di kanan atas
  doc.fontSize(8.5).font('Helvetica').fillColor('#111827')
    .text('Nomor', 440, 34, { width: 118, align: 'center' })
  doc.moveTo(440, 48).lineTo(558, 48).strokeColor('#374151').lineWidth(0.8).stroke()
  doc.fontSize(9).font('Helvetica').fillColor('#111827')
    .text(inv.invoiceNumber, 440, 52, { width: 118, align: 'center' })

  // Kepada Yth.
  let y = 74
  doc.fontSize(8).font('Helvetica-Oblique').fillColor('#374151').text('Kepada Yth.,', 36, y)
  y += 12
  doc.fontSize(9.5).font('Helvetica-Bold').fillColor('#111827').text(client.companyName || '-', 36, y, { width: 350 })
  doc.fontSize(8.5).font('Helvetica').fillColor('#111827')
    .text(`Phone: ${client.picPhone || client.phone || ''}`, 415, y, { width: 145 })
  y += 13
  doc.fontSize(8.5).font('Helvetica').fillColor('#111827')
    .text(client.billingAddress || '-', 36, y, { width: 355 })
  doc.text(`Email: ${client.picEmail || client.email || ''}`, 415, y, { width: 145 })

  const tableTop = Math.max(doc.y + 8, 122)
  const colX = [36, 98, 396, 478, 559] // 4 kolom: Jumlah, Uraian, Nilai Kontrak, Nilai Tagihan
  const headerH = 26

  doc.lineWidth(0.8).strokeColor('#111827')
  doc.rect(colX[0], tableTop, colX[4] - colX[0], headerH).stroke()
  for (let i = 1; i < 4; i++)
    doc.moveTo(colX[i], tableTop).lineTo(colX[i], tableTop + headerH).stroke()

  doc.fontSize(8.5).font('Helvetica').fillColor('#111827')
    .text('Jumlah', colX[0], tableTop + 8, { width: colX[1] - colX[0], align: 'center' })
    .text('Uraian', colX[1], tableTop + 8, { width: colX[2] - colX[1], align: 'center' })
    .text('Nilai Kontrak\n( ID Rupiah )', colX[2], tableTop + 3, { width: colX[3] - colX[2], align: 'center' })
    .text('Nilai Tagihan\n( ID Rupiah )', colX[3], tableTop + 3, { width: colX[4] - colX[3], align: 'center' })

  const bodyTop = tableTop + headerH
  let uY = bodyTop + 8
  const projectHeadline = project.name
    ? `${project.name}${project.clientPoNumber ? ` sesuai SPK/PO No. ${project.clientPoNumber}` : ''}`
    : (inv.notes || 'Penagihan Pekerjaan')

  doc.fontSize(8.5).font('Helvetica').fillColor('#111827')
    .text(projectHeadline, colX[1] + 6, uY, { width: colX[2] - colX[1] - 12 })
  uY = doc.y + 10

  const itemSummary = (inv.items || []).map(it => `${it.description}${it.qty > 1 ? ` (x${it.qty})` : ''}`).join('; ')
  const paymentNote = milestone.title
    ? `${milestone.title}${inv.notes ? ` — ${inv.notes}` : ''}`
    : (itemSummary || inv.notes || '-')

  const rowValY = uY
  doc.text(pctLabel, colX[0] + 4, rowValY, { width: colX[1] - colX[0] - 8, align: 'center' })
  doc.text(paymentNote, colX[1] + 6, uY, { width: colX[2] - colX[1] - 12 })
  doc.text(formatCommaNumber(contractValue), colX[2] + 4, rowValY, { width: colX[3] - colX[2] - 8, align: 'right' })
  doc.text(formatCommaNumber(dpp), colX[3] + 4, rowValY, { width: colX[4] - colX[3] - 8, align: 'right' })
  uY = doc.y + 10

  if (inv.discountAmount > 0) {
    doc.text('Diskon', colX[1] + 6, uY, { width: colX[2] - colX[1] - 12, align: 'right' })
    doc.text(`- ${formatCommaNumber(inv.discountAmount)}`, colX[3] + 4, uY, { width: colX[4] - colX[3] - 8, align: 'right' })
    uY += 13
  }
  doc.text(`PPN ${inv.taxPercent}%`, colX[1] + 6, uY, { width: colX[2] - colX[1] - 12, align: 'right' })
  doc.text(formatCommaNumber(inv.taxAmount), colX[3] + 4, uY, { width: colX[4] - colX[3] - 8, align: 'right' })
  uY += 13
  if (inv.pph23Amount > 0) {
    doc.text(`Potongan PPh 23 (${inv.pph23Percent}%)`, colX[1] + 6, uY, { width: colX[2] - colX[1] - 12, align: 'right' })
    doc.text(`- ${formatCommaNumber(inv.pph23Amount)}`, colX[3] + 4, uY, { width: colX[4] - colX[3] - 8, align: 'right' })
    uY += 13
  }
  doc.font('Helvetica-Bold').text('Total', colX[1] + 6, uY, { width: colX[2] - colX[1] - 12, align: 'right' })
  doc.text(formatCommaNumber(inv.grandTotal), colX[3] + 4, uY, { width: colX[4] - colX[3] - 8, align: 'right' })
  uY += 16

  const bodyH = Math.max(105, uY - bodyTop)
  doc.rect(colX[0], bodyTop, colX[4] - colX[0], bodyH).stroke()
  for (let i = 1; i < 4; i++)
    doc.moveTo(colX[i], bodyTop).lineTo(colX[i], bodyTop + bodyH).stroke()

  // Terbilang
  y = bodyTop + bodyH + 6
  doc.fontSize(7.5).font('Helvetica-Oblique').fillColor('#374151').text('terbilang:', 36, y)
  y += 10
  doc.fontSize(8.5).font('Helvetica-BoldOblique').fillColor('#111827')
    .text(terbilangText, 55, y, { width: 500 })

  // Cara Pembayaran, QR, Tanda Tangan
  y = doc.y + 8
  doc.fontSize(8).font('Helvetica').fillColor('#111827').text('Cara Pembayaran :', 36, y)
  doc.text('Hormat kami,', 445, y, { width: 112, align: 'center' })

  const cashY = y + 12
  doc.fontSize(8).font('Helvetica').text('C A S H / C H E Q U E / G I R O', 36, cashY)
  doc.moveTo(36, cashY + 4).lineTo(175, cashY + 4).strokeColor('#111827').lineWidth(0.7).stroke()

  doc.text('T R A N S F E R / Q R I S', 36, cashY + 12)
  doc.text('Bank   : M A N D I R I', 36, cashY + 24)
  doc.text('a/c    : 133-00-33-0000-35', 36, cashY + 35)
  doc.text('a/n    : PT NIRWANA TIRTA NUSANTARA ( NIRTARA )', 36, cashY + 46)

  doc.image(qrBuffer, 325, y + 4, { width: 64, height: 64 })

  doc.moveTo(445, y + 60).lineTo(557, y + 60).strokeColor('#374151').lineWidth(0.8).stroke()
  doc.fontSize(8.5).font('Helvetica').text(signerName, 445, y + 64, { width: 112, align: 'center' })

  // =========================================================================
  // GARIS POTONG TENGAH
  // =========================================================================
  const cutY = 432
  doc.save()
  doc.dash(4, { space: 4 })
  doc.moveTo(20, cutY).lineTo(575, cutY).strokeColor('#9CA3AF').lineWidth(0.8).stroke()
  doc.restore()

  // =========================================================================
  // BAGIAN BAWAH: DRAFT KUITANSI / KUITANSI
  // =========================================================================
  const kTitle = isDraft ? 'DRAFT KUITANSI' : 'KUITANSI'
  doc.fontSize(14).font('Helvetica').fillColor('#111827')
    .text(kTitle, 170, cutY + 20, { width: 255, align: 'center' })

  doc.fontSize(8.5).font('Helvetica').fillColor('#111827')
    .text('Nomor', 440, cutY + 16, { width: 118, align: 'center' })
  doc.moveTo(440, cutY + 29).lineTo(558, cutY + 29).strokeColor('#374151').lineWidth(0.8).stroke()
  doc.fontSize(9).font('Helvetica').text(inv.invoiceNumber, 440, cutY + 33, { width: 118, align: 'center' })

  let ky = cutY + 46
  doc.fontSize(8).font('Helvetica-Oblique').fillColor('#374151').text('Sudah terima dari:', 36, ky)
  ky += 12
  doc.fontSize(9.5).font('Helvetica-Bold').fillColor('#111827').text(client.companyName || '-', 36, ky, { width: 520 })
  ky += 13
  doc.fontSize(8.5).font('Helvetica').fillColor('#111827').text(client.billingAddress || '-', 36, ky, { width: 520 })

  ky = Math.max(doc.y + 8, cutY + 90)
  doc.rect(36, ky, 523, 24).strokeColor('#374151').lineWidth(0.8).stroke()
  doc.fontSize(11).font('Helvetica').fillColor('#111827').text('IDR', 46, ky + 6)
  doc.fontSize(11).font('Helvetica-Bold').text(formatCommaNumber(inv.grandTotal), 200, ky + 6, { width: 350, align: 'right' })

  ky += 30
  doc.fontSize(7.5).font('Helvetica-Oblique').fillColor('#374151').text('terbilang:', 36, ky)
  ky += 10
  doc.fontSize(8.5).font('Helvetica-BoldOblique').fillColor('#111827').text(terbilangText, 55, ky, { width: 500 })

  ky = doc.y + 10
  doc.moveTo(36, ky).lineTo(559, ky).strokeColor('#374151').lineWidth(0.8).stroke()
  ky += 5
  doc.fontSize(8).font('Helvetica-Oblique').fillColor('#111827')
    .text(`Untuk ${paymentNote}:`, 36, ky, { width: 520 })
  ky = doc.y + 2
  doc.fontSize(8.5).font('Helvetica').text(projectHeadline, 48, ky, { width: 508 })

  const bottomY = Math.max(doc.y + 14, 700)
  doc.image(qrBuffer, 36, bottomY, { width: 72, height: 72 })

  doc.fontSize(8.5).font('Helvetica').fillColor('#111827')
    .text(dateLabel, 445, bottomY, { width: 112, align: 'center' })
  if (isDraft) {
    doc.fontSize(8).font('Helvetica-Oblique').fillColor('#6B7280')
      .text('materai 10.000', 445, bottomY + 34, { width: 112, align: 'center' })
  }
  doc.moveTo(445, bottomY + 66).lineTo(557, bottomY + 66).strokeColor('#374151').lineWidth(0.8).stroke()
  doc.fontSize(8.5).font('Helvetica').fillColor('#111827')
    .text(signerName, 445, bottomY + 70, { width: 112, align: 'center' })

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
