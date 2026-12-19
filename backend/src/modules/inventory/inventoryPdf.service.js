const PDFDocument = require('pdfkit')
const QRCode = require('qrcode')
const bwipjs = require('bwip-js')
const env = require('../../config/env')

const generateBarcodePng = text => bwipjs.toBuffer({
  bcid: 'code128',
  text: String(text),
  scale: 2,
  height: 8,
  includetext: false,
})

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

const getFrontendBaseUrl = () => {
  const firstOrigin = String(env.corsOrigin || 'http://localhost:5173').split(',')[0].trim()
  return firstOrigin.replace(/\/$/, '')
}

const streamPurchaseOrderPdf = (res, po) => {
  const safeName = `${po.poNumber.replace(/[/\\?%*:|"<>]/g, '-')}.pdf`
  res.setHeader('Content-Type', 'application/pdf')
  res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`)

  const doc = new PDFDocument({ size: 'A4', margin: 45 })
  doc.pipe(res)

  const supplier = po.supplierId || {}
  const warehouse = po.warehouseId || {}

  doc.fontSize(18).font('Helvetica-Bold').fillColor('#111827').text('NIRTARA', 45, 45)
  doc.fontSize(9).font('Helvetica').fillColor('#6B7280')
    .text('NIRTARA Company Management — Purchase Order Resmi', 45, 67)

  doc.fontSize(16).font('Helvetica-Bold').fillColor('#111827')
    .text('PURCHASE ORDER', 340, 45, { align: 'right', width: 210 })
  doc.fontSize(10).font('Helvetica').fillColor('#374151')
    .text(`No: ${po.poNumber}`, 340, 66, { align: 'right', width: 210 })
    .text(`Tanggal: ${formatDateId(po.orderDate)}`, 340, 80, { align: 'right', width: 210 })
    .text(`Est. Tiba: ${formatDateId(po.expectedDate)}`, 340, 94, { align: 'right', width: 210 })

  doc.moveTo(45, 115).lineTo(550, 115).strokeColor('#D1D5DB').stroke()

  doc.fontSize(9).font('Helvetica-Bold').fillColor('#6B7280').text('SUPPLIER:', 45, 128)
  doc.fontSize(11).font('Helvetica-Bold').fillColor('#111827').text(supplier.name || '-', 45, 142)
  doc.fontSize(9).font('Helvetica').fillColor('#374151')
    .text(supplier.address || '-', 45, 158, { width: 250 })
    .text(`PIC: ${supplier.contactPerson || '-'} | Telp: ${supplier.phone || '-'}`, 45, 184)

  doc.fontSize(9).font('Helvetica-Bold').fillColor('#6B7280').text('KIRIM KE GUDANG:', 330, 128)
  doc.fontSize(10).font('Helvetica-Bold').fillColor('#111827').text(`${warehouse.name || '-'} (${warehouse.code || ''})`, 330, 142)
  doc.fontSize(9).font('Helvetica').fillColor('#374151')
    .text(warehouse.address || '-', 330, 158, { width: 220 })
    .text(`TOP: ${supplier.paymentTermsDays ?? 30} Hari`, 330, 184)

  let y = 215
  doc.rect(45, y, 505, 22).fill('#F3F4F6')
  doc.fillColor('#111827').font('Helvetica-Bold').fontSize(9)
    .text('No', 52, y + 6, { width: 25 })
    .text('SKU & Nama Barang', 80, y + 6, { width: 215 })
    .text('Qty', 300, y + 6, { width: 55, align: 'right' })
    .text('Harga Satuan', 360, y + 6, { width: 90, align: 'right' })
    .text('Subtotal', 455, y + 6, { width: 90, align: 'right' })

  y += 28
  doc.font('Helvetica').fontSize(9).fillColor('#1F2937')

  for (let i = 0; i < (po.items || []).length; i++) {
    const line = po.items[i]
    const item = line.itemId || {}
    doc.text(String(i + 1), 52, y, { width: 25 })
    doc.text(`${item.sku || ''} — ${item.name || '-'}`, 80, y, { width: 215 })
    doc.text(`${line.qtyOrdered} ${item.unit || 'unit'}`, 300, y, { width: 55, align: 'right' })
    doc.text(formatIdr(line.unitCost), 360, y, { width: 90, align: 'right' })
    doc.text(formatIdr(line.lineTotal), 455, y, { width: 90, align: 'right' })
    y += 22
    doc.moveTo(45, y - 4).lineTo(550, y - 4).strokeColor('#E5E7EB').stroke()
  }

  y += 12
  doc.text('Subtotal:', 340, y, { width: 110, align: 'right' }).text(formatIdr(po.subtotal), 455, y, { width: 90, align: 'right' })
  y += 16
  doc.text(`PPN (${po.taxPercent}%):`, 340, y, { width: 110, align: 'right' }).text(formatIdr(po.taxAmount), 455, y, { width: 90, align: 'right' })
  y += 18
  doc.font('Helvetica-Bold').fontSize(10)
    .text('GRAND TOTAL:', 340, y, { width: 110, align: 'right' })
    .text(formatIdr(po.grandTotal), 455, y, { width: 90, align: 'right' })

  y += 45
  doc.font('Helvetica').fontSize(9)
    .text('Dibuat oleh,', 50, y)
    .text('Disetujui oleh (Director),', 350, y)
  doc.font('Helvetica-Bold')
    .text(po.createdBy?.name || 'Admin Gudang', 50, y + 45)
    .text(po.approval?.reviewedBy?.name || 'Director NIRTARA', 350, y + 45)

  doc.end()
}

/**
 * Cetak Label Stiker QR Code (Satuan atau Batch)
 * Format: 'a4_grid' (3 kolom x 8 baris per halaman A4) atau 'thermal_50x30' (50mm x 30mm per halaman)
 */
const streamSerialLabelsPdf = async (res, serialDocs, format = 'a4_grid', filename = 'nirtara-qr-labels.pdf') => {
  res.setHeader('Content-Type', 'application/pdf')
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`)

  const baseUrl = getFrontendBaseUrl()

  if (format === 'thermal_50x30') {
    // 50mm x 30mm = 141.73pt x 85.04pt
    const doc = new PDFDocument({ size: [142, 85], margin: 4, autoFirstPage: false })
    doc.pipe(res)

    for (const s of serialDocs) {
      doc.addPage()
      const qrUrl = `${baseUrl}/inventory/serials/${encodeURIComponent(s.serialNumber)}`
      const [qrBuf, barBuf] = await Promise.all([
        QRCode.toBuffer(qrUrl, { width: 120, margin: 1 }),
        generateBarcodePng(s.serialNumber),
      ])
      const item = s.itemId || {}

      doc.image(qrBuf, 5, 10, { width: 46, height: 46 })
      doc.font('Helvetica-Bold').fontSize(6.5).fillColor('#111827').text('NIRTARA', 55, 7, { width: 82 })
      doc.font('Helvetica').fontSize(5.5).fillColor('#374151')
        .text((item.name || '-').slice(0, 32), 55, 16, { width: 82 })
        .text(`SKU: ${item.sku || '-'}`, 55, 31, { width: 82 })
      doc.font('Helvetica-Bold').fontSize(6).fillColor('#111827')
        .text(`SN: ${s.serialNumber}`, 55, 40, { width: 82 })
      doc.image(barBuf, 8, 59, { width: 126, height: 18 })
    }
    doc.end()
    return
  }

  // Default: A4 Grid (3 kolom x 7 baris = 21 stiker per halaman)
  const doc = new PDFDocument({ size: 'A4', margin: 24 })
  doc.pipe(res)

  const cols = 3
  const rows = 7
  const cellW = 176
  const cellH = 104
  const gapX = 10
  const gapY = 10
  const startX = 24
  const startY = 24

  for (let i = 0; i < serialDocs.length; i++) {
    if (i > 0 && i % (cols * rows) === 0)
      doc.addPage()

    const idxInPage = i % (cols * rows)
    const col = idxInPage % cols
    const row = Math.floor(idxInPage / cols)
    const x = startX + col * (cellW + gapX)
    const y = startY + row * (cellH + gapY)

    const s = serialDocs[i]
    const item = s.itemId || {}
    const qrUrl = `${baseUrl}/inventory/serials/${encodeURIComponent(s.serialNumber)}`
    const [qrBuf, barBuf] = await Promise.all([
      QRCode.toBuffer(qrUrl, { width: 140, margin: 1 }),
      generateBarcodePng(s.serialNumber),
    ])

    doc.roundedRect(x, y, cellW, cellH, 4).strokeColor('#D1D5DB').lineWidth(0.8).stroke()
    doc.image(qrBuf, x + 7, y + 8, { width: 58, height: 58 })

    doc.font('Helvetica-Bold').fontSize(8).fillColor('#111827')
      .text('NIRTARA', x + 70, y + 8, { width: 100 })
    doc.font('Helvetica').fontSize(7).fillColor('#374151')
      .text((item.name || '-').slice(0, 40), x + 70, y + 20, { width: 100 })
      .text(`SKU: ${item.sku || '-'}`, x + 70, y + 42, { width: 100 })
    doc.font('Helvetica-Bold').fontSize(7).fillColor('#111827')
      .text(`SN: ${s.serialNumber}`, x + 70, y + 54, { width: 100 })
    doc.image(barBuf, x + 10, y + 72, { width: 156, height: 24 })
  }

  doc.end()
}

module.exports = {
  streamPurchaseOrderPdf,
  streamSerialLabelsPdf,
}
