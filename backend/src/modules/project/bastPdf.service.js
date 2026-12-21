const fs = require('fs')
const path = require('path')
const PDFDocument = require('pdfkit')
const { PDFDocument: PDFLibDocument, StandardFonts, rgb } = require('pdf-lib')
const env = require('../../config/env')
const { applyLetterheadToBuffer } = require('../../utils/pdfLetterhead')

const UPLOADS_ROOT = path.resolve(__dirname, '../../..', env.uploadDir)

const DOC_TYPE_LABELS = {
  spk_po: 'Copy SPK / PO',
  delivery_order: 'Delivery Order (DO)',
  test_commissioning: 'Test Commissioning',
  photo_evidence: 'Dokumentasi Foto Lapangan',
  other: 'Dokumen Pendukung',
}

const formatDateId = value => {
  if (!value)
    return '-'
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(new Date(value))
}

const resolveUploadPath = fileUrl => {
  if (!fileUrl || typeof fileUrl !== 'string')
    return null
  let pathname = fileUrl.trim()
  if (/^https?:\/\//i.test(pathname)) {
    try {
      pathname = new URL(pathname).pathname
    } catch {
      return null
    }
  }
  const cleanRel = pathname.replace(/^\/+/, '').replace(/^uploads[\\/]/i, '')
  if (!cleanRel)
    return null
  const resolved = path.resolve(UPLOADS_ROOT, cleanRel)
  if (!resolved.startsWith(UPLOADS_ROOT + path.sep))
    return null
  return fs.existsSync(resolved) ? resolved : null
}

const buildMainBastBuffer = bast => new Promise((resolve, reject) => {
  const doc = new PDFDocument({ size: 'A4', margins: { top: 112, bottom: 75, left: 50, right: 50 } })
  const chunks = []
  doc.on('data', chunk => chunks.push(chunk))
  doc.on('end', () => resolve(Buffer.concat(chunks)))
  doc.on('error', reject)

  const project = bast.projectId || {}
  const client = project.clientId || {}
  const pm = project.pmId || {}

  // Judul BAST (di bawah kop surat)
  doc.fontSize(14).font('Helvetica-Bold').fillColor('#111827')
    .text('BERITA ACARA SERAH TERIMA (BAST)', 50, 112, { align: 'center' })
  doc.fontSize(10).font('Helvetica').fillColor('#374151')
    .text(`Nomor: ${bast.bastNumber}`, { align: 'center' })
    .text(`Jenis: ${bast.isFinal ? 'BAST Final (Serah Terima Akhir)' : 'BAST Parsial / Tahap'}`, { align: 'center' })

  doc.moveDown(1.5)
  doc.fontSize(10).font('Helvetica').fillColor('#1F2937')
    .text(
      `Pada hari ini, tanggal ${formatDateId(bast.handoverDate)}, telah dilaksanakan serah terima hasil pekerjaan proyek dengan rincian sebagai berikut:`,
      { align: 'justify' },
    )

  doc.moveDown(1)
  const infoRows = [
    ['Nomor Proyek', project.projectNumber || '-'],
    ['Nama Proyek', project.name || '-'],
    ['Perusahaan Klien', client.companyName || '-'],
    ['Alamat Lokasi / Site', project.siteAddress || client.siteAddress || '-'],
    ['No. PO / SPK Klien', project.clientPoNumber || '-'],
    ['Perwakilan Klien', `${bast.clientRepresentativeName} (${bast.clientRepresentativeRole || '-'})`],
    ['Project Manager NIRTARA', pm.name || '-'],
    ['Masa Garansi', `${bast.warrantyMonths ?? 0} Bulan sejak tanggal serah terima`],
  ]

  for (const [label, val] of infoRows) {
    const y = doc.y
    doc.font('Helvetica-Bold').text(label, 55, y, { width: 165 })
    doc.font('Helvetica').text(`: ${val}`, 225, y, { width: 320 })
    doc.moveDown(0.4)
  }

  doc.moveDown(1)
  doc.font('Helvetica-Bold').text('Ringkasan Hasil Pekerjaan:')
  doc.moveDown(0.3)
  doc.font('Helvetica').text(bast.summary || 'Seluruh pekerjaan telah diselesaikan sesuai ruang lingkup kontrak.', { align: 'justify' })

  if (bast.punchListNotes) {
    doc.moveDown(0.8)
    doc.font('Helvetica-Bold').text('Catatan / Punch List:')
    doc.moveDown(0.3)
    doc.font('Helvetica').text(bast.punchListNotes, { align: 'justify' })
  }

  const supportingDocs = Array.isArray(bast.supportingDocs) ? bast.supportingDocs : []
  if (supportingDocs.length > 0) {
    doc.moveDown(0.8)
    doc.font('Helvetica-Bold').text('Dokumen Pendukung Terlampir:')
    doc.moveDown(0.3)
    supportingDocs.forEach((item, idx) => {
      const typeLabel = DOC_TYPE_LABELS[item.docType] || 'Lampiran'
      doc.font('Helvetica').fontSize(9.5).text(`${idx + 1}. [${typeLabel}] ${item.title || '-'}`)
    })
    doc.fontSize(10)
  }

  doc.moveDown(2)
  const signY = doc.y
  doc.font('Helvetica').text('Pihak Pertama (NIRTARA),', 55, signY)
  doc.font('Helvetica').text('Pihak Kedua (Klien),', 340, signY)

  doc.font('Helvetica-Bold')
    .text(pm.name || 'Project Manager', 55, signY + 65)
    .text(bast.clientRepresentativeName || 'Perwakilan Klien', 340, signY + 65)

  doc.font('Helvetica').fontSize(9).fillColor('#6B7280')
    .text('Project Manager', 55, signY + 80)
    .text(bast.clientRepresentativeRole || client.companyName || '', 340, signY + 80)

  doc.end()
})

const appendSupportingDocs = async (mergedPdf, supportingDocs = [], bastNumber = '') => {
  if (!supportingDocs.length)
    return

  const [fontBold, fontRegular] = await Promise.all([
    mergedPdf.embedFont(StandardFonts.HelveticaBold),
    mergedPdf.embedFont(StandardFonts.Helvetica),
  ])

  const photoItems = []

  for (const item of supportingDocs) {
    const filePath = resolveUploadPath(item.fileUrl)
    if (!filePath)
      continue

    const ext = path.extname(filePath).toLowerCase()
    if (item.docType === 'photo_evidence' && ['.png', '.jpg', '.jpeg'].includes(ext)) {
      photoItems.push({ item, filePath, ext })
      continue
    }

    try {
      const fileBytes = fs.readFileSync(filePath)
      if (ext === '.pdf') {
        const attPdf = await PDFLibDocument.load(fileBytes, { ignoreEncryption: true })
        const copiedPages = await mergedPdf.copyPages(attPdf, attPdf.getPageIndices())
        for (const page of copiedPages)
          mergedPdf.addPage(page)
      } else if (['.png', '.jpg', '.jpeg'].includes(ext)) {
        const img = ext === '.png'
          ? await mergedPdf.embedPng(fileBytes)
          : await mergedPdf.embedJpg(fileBytes)
        const page = mergedPdf.addPage([595.28, 841.89])
        const typeLabel = DOC_TYPE_LABELS[item.docType] || 'Lampiran'
        page.drawText(`Lampiran (${typeLabel}): ${item.title || '-'}`, {
          x: 45,
          y: 805,
          size: 10,
          font: fontBold,
          color: rgb(0.15, 0.18, 0.24),
        })

        const maxW = 505
        const maxH = 740
        const scale = Math.min(maxW / img.width, maxH / img.height, 1)
        const drawW = img.width * scale
        const drawH = img.height * scale
        page.drawImage(img, {
          x: (595.28 - drawW) / 2,
          y: 785 - drawH,
          width: drawW,
          height: drawH,
        })
      }
    } catch {
      // Lewati lampiran yang rusak/tidak kompatibel agar BAST utama tetap bisa diunduh
    }
  }

  // Render foto dokumentasi lapangan dalam grid 2x2 (4 foto per halaman A4)
  if (photoItems.length > 0) {
    const pageW = 595.28
    const pageH = 841.89
    const marginX = 40
    const gapX = 16
    const gapY = 18
    const boxW = (pageW - marginX * 2 - gapX) / 2
    const boxH = 325
    const imgPad = 8
    const captionH = 38

    let currentPage = null
    for (let i = 0; i < photoItems.length; i++) {
      const slot = i % 4
      if (slot === 0) {
        currentPage = mergedPdf.addPage([pageW, pageH])
        currentPage.drawText(`LAMPIRAN DOKUMENTASI FOTO — ${bastNumber || 'BAST'}`, {
          x: marginX,
          y: pageH - 42,
          size: 11,
          font: fontBold,
          color: rgb(0.1, 0.14, 0.2),
        })
        currentPage.drawLine({
          start: { x: marginX, y: pageH - 50 },
          end: { x: pageW - marginX, y: pageH - 50 },
          thickness: 0.75,
          color: rgb(0.82, 0.84, 0.88),
        })
      }

      const col = slot % 2
      const row = Math.floor(slot / 2)
      const boxX = marginX + col * (boxW + gapX)
      const boxTopY = pageH - 68 - row * (boxH + gapY)
      const boxY = boxTopY - boxH

      currentPage.drawRectangle({
        x: boxX,
        y: boxY,
        width: boxW,
        height: boxH,
        borderColor: rgb(0.85, 0.87, 0.9),
        borderWidth: 0.75,
      })

      const { item, filePath, ext } = photoItems[i]
      try {
        const fileBytes = fs.readFileSync(filePath)
        const img = ext === '.png'
          ? await mergedPdf.embedPng(fileBytes)
          : await mergedPdf.embedJpg(fileBytes)

        const availW = boxW - imgPad * 2
        const availH = boxH - imgPad * 2 - captionH
        const scale = Math.min(availW / img.width, availH / img.height, 1)
        const drawW = img.width * scale
        const drawH = img.height * scale
        const imgX = boxX + (boxW - drawW) / 2
        const imgY = boxY + captionH + imgPad + (availH - drawH) / 2

        currentPage.drawImage(img, { x: imgX, y: imgY, width: drawW, height: drawH })
      } catch {
        currentPage.drawText('(Gagal memuat gambar)', {
          x: boxX + 20,
          y: boxY + boxH / 2,
          size: 9,
          font: fontRegular,
          color: rgb(0.6, 0.2, 0.2),
        })
      }

      const rawTitle = (item.title || 'Dokumentasi Lapangan').replace(/\s+/g, ' ').trim()
      const caption = `${i + 1}. ${rawTitle.length > 90 ? `${rawTitle.slice(0, 87)}...` : rawTitle}`
      currentPage.drawText(caption, {
        x: boxX + imgPad,
        y: boxY + 24,
        size: 8.5,
        lineHeight: 11,
        maxWidth: boxW - imgPad * 2,
        font: fontBold,
        color: rgb(0.18, 0.22, 0.28),
      })
    }
  }
}

const streamBastPdf = async (res, bast) => {
  const safeFilename = `${bast.bastNumber.replace(/[/\\?%*:|"<>]/g, '-')}.pdf`
  res.setHeader('Content-Type', 'application/pdf')
  res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}"`)

  const rawBastBuffer = await buildMainBastBuffer(bast)
  const mainWithLetterhead = await applyLetterheadToBuffer(rawBastBuffer)

  const supportingDocs = Array.isArray(bast.supportingDocs) ? bast.supportingDocs : []
  let finalBuffer = mainWithLetterhead

  if (supportingDocs.length > 0) {
    const mergedPdf = await PDFLibDocument.load(mainWithLetterhead)
    await appendSupportingDocs(mergedPdf, supportingDocs, bast.bastNumber)
    finalBuffer = Buffer.from(await mergedPdf.save())
  }

  if (!res.headersSent)
    res.setHeader('Content-Length', finalBuffer.length)
  res.end(finalBuffer)
}

module.exports = {
  streamBastPdf,
}
