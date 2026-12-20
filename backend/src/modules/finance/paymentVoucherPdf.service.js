const PDFDocument = require('pdfkit')

const formatIdr = amount => `Rp ${new Intl.NumberFormat('id-ID').format(Math.round(Number(amount) || 0))}`

const formatDateId = value => {
  if (!value) return '-'
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(new Date(value))
}

const sourceTypeLabel = type => {
  const map = {
    vendor_bill: 'Vendor Bill',
    expense: 'Reimburse / Expense',
    cash_advance: 'Kasbon Proyek',
    tax_payment: 'Setor Pajak',
    other: 'Lainnya',
  }
  return map[type] || type
}

const statusLabel = status => {
  const map = {
    pending_approval: 'MENUNGGU APPROVAL',
    approved: 'DISETUJUI (SIAP TRANSFER)',
    paid: 'SUDAH DIBAYAR',
    rejected: 'DITOLAK',
  }
  return map[status] || status
}

const streamPaymentVoucherPdf = (res, pv) => {
  const safeName = `${pv.voucherNumber.replace(/[/\\?%*:|"<>]/g, '-')}.pdf`
  res.setHeader('Content-Type', 'application/pdf')
  res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`)

  const doc = new PDFDocument({ size: 'A4', margin: 40 })
  doc.pipe(res)

  // Header
  doc.fontSize(18).font('Helvetica-Bold').fillColor('#111827').text('NIRTARA', 40, 40)
  doc.fontSize(9).font('Helvetica').fillColor('#6B7280').text('NIRTARA Company Management — Payment Voucher', 40, 62)

  doc.fontSize(16).font('Helvetica-Bold').fillColor('#111827').text('PAYMENT VOUCHER', 330, 40, { align: 'right', width: 225 })
  doc.fontSize(9.5).font('Helvetica').fillColor('#374151')
    .text(`No. Voucher: ${pv.voucherNumber}`, 330, 62, { align: 'right', width: 225 })
    .text(`Tanggal: ${formatDateId(pv.voucherDate)}`, 330, 76, { align: 'right', width: 225 })
    .text(`Status: ${statusLabel(pv.status)}`, 330, 90, { align: 'right', width: 225 })

  doc.moveTo(40, 110).lineTo(555, 110).strokeColor('#D1D5DB').stroke()

  // Info Penerima & Pembayaran
  let y = 122
  doc.fontSize(9).font('Helvetica-Bold').fillColor('#6B7280').text('DIBAYARKAN KEPADA:', 40, y)
  doc.fontSize(11).font('Helvetica-Bold').fillColor('#111827').text(pv.payeeName || '-', 40, y + 14)
  doc.fontSize(9).font('Helvetica').fillColor('#374151')
    .text(`Rekening Tujuan: ${pv.payeeBankInfo || '-'}`, 40, y + 30, { width: 260 })

  doc.fontSize(9).font('Helvetica-Bold').fillColor('#6B7280').text('METODE & SUMBER DANA:', 320, y)
  doc.fontSize(9).font('Helvetica').fillColor('#374151')
    .text(`Metode: ${String(pv.paymentMethod || 'bank_transfer').replace('_', ' ').toUpperCase()}`, 320, y + 14)
    .text(`Sumber Kas/Bank: ${pv.bankAccountId ? `${pv.bankAccountId.code} — ${pv.bankAccountId.name}` : 'Ditentukan saat transfer'}`, 320, y + 28, { width: 235 })
    .text(`Ref. Transfer / NTPN: ${pv.transferReference || '-'}`, 320, y + 42, { width: 235 })

  y += 68

  // Tabel Rincian Kebutuhan
  doc.rect(40, y, 515, 22).fill('#4F46E5')
  doc.fontSize(9).font('Helvetica-Bold').fillColor('#FFFFFF')
    .text('No', 48, y + 6, { width: 25 })
    .text('Jenis / Ref', 75, y + 6, { width: 110 })
    .text('Keterangan Kebutuhan', 190, y + 6, { width: 245 })
    .text('Nominal', 440, y + 6, { align: 'right', width: 105 })

  y += 26

  pv.items.forEach((item, idx) => {
    if (y > 620) {
      doc.addPage()
      y = 40
    }
    const refText = item.referenceNumber
      ? `${sourceTypeLabel(item.sourceType)}\n(${item.referenceNumber})`
      : sourceTypeLabel(item.sourceType)

    doc.fontSize(8.5).font('Helvetica').fillColor('#111827')
      .text(String(idx + 1), 48, y, { width: 25 })
      .text(refText, 75, y, { width: 110 })
      .text(item.description || '-', 190, y, { width: 245 })
      .text(formatIdr(item.amount), 440, y, { align: 'right', width: 105 })

    y = Math.max(doc.y, y + 22) + 6
    doc.moveTo(40, y - 3).lineTo(555, y - 3).strokeColor('#E5E7EB').stroke()
  })

  // Total Box
  y += 6
  doc.rect(320, y, 235, 26).fill('#F3F4F6')
  doc.fontSize(10).font('Helvetica-Bold').fillColor('#111827')
    .text('TOTAL PEMBAYARAN:', 330, y + 8, { width: 115 })
    .text(formatIdr(pv.totalAmount), 440, y + 8, { align: 'right', width: 105 })

  y += 38
  if (pv.notes) {
    doc.fontSize(8.5).font('Helvetica-Oblique').fillColor('#4B5563').text(`Catatan: ${pv.notes}`, 40, y, { width: 515 })
    y = doc.y + 16
  }

  // Kotak Tanda Tangan (Auditable Sign-Off)
  if (y > 640) {
    doc.addPage()
    y = 40
  }
  y += 12
  doc.fontSize(9).font('Helvetica-Bold').fillColor('#111827').text('OTORISASI & TANDA TANGAN SEBELUM TRANSFER', 40, y)
  y += 16

  const sigCols = [
    { title: 'Disiapkan Oleh (Finance)', name: pv.preparedBy?.name || '_________________', date: formatDateId(pv.createdAt) },
    { title: 'Disetujui Oleh (Director)', name: pv.approvedBy?.name || '_________________', date: pv.approvedAt ? formatDateId(pv.approvedAt) : 'Tanggal: _________' },
    { title: 'Dibayar / Diterima', name: pv.paidBy?.name || '_________________', date: pv.paidAt ? formatDateId(pv.paidAt) : 'Tanggal: _________' },
  ]

  sigCols.forEach((col, idx) => {
    const x = 40 + idx * 175
    doc.rect(x, y, 165, 92).strokeColor('#D1D5DB').stroke()
    doc.fontSize(8.5).font('Helvetica-Bold').fillColor('#374151').text(col.title, x + 8, y + 8, { width: 149, align: 'center' })
    doc.fontSize(8.5).font('Helvetica-Bold').fillColor('#111827').text(col.name, x + 8, y + 62, { width: 149, align: 'center' })
    doc.fontSize(7.5).font('Helvetica').fillColor('#6B7280').text(col.date, x + 8, y + 76, { width: 149, align: 'center' })
  })

  doc.end()
}

module.exports = {
  streamPaymentVoucherPdf,
}
