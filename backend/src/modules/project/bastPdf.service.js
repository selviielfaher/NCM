const PDFDocument = require('pdfkit')

const formatDateId = value => {
  if (!value)
    return '-'
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(new Date(value))
}

const streamBastPdf = (res, bast) => {
  const safeFilename = `${bast.bastNumber.replace(/[/\\?%*:|"<>]/g, '-')}.pdf`
  res.setHeader('Content-Type', 'application/pdf')
  res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}"`)

  const doc = new PDFDocument({ size: 'A4', margin: 50 })
  doc.pipe(res)

  const project = bast.projectId || {}
  const client = project.clientId || {}
  const pm = project.pmId || {}

  // Kop Surat
  doc.fontSize(18).font('Helvetica-Bold').fillColor('#111827').text('NIRTARA', 50, 45)
  doc.fontSize(9).font('Helvetica').fillColor('#6B7280')
    .text('NIRTARA Company Management — Berita Acara Serah Terima Pekerjaan', 50, 67)

  doc.moveTo(50, 86).lineTo(545, 86).strokeColor('#1F2937').lineWidth(1.5).stroke()

  // Judul BAST
  doc.moveDown(1.5)
  doc.fontSize(14).font('Helvetica-Bold').fillColor('#111827')
    .text('BERITA ACARA SERAH TERIMA (BAST)', { align: 'center' })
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

  doc.moveDown(2.5)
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
}

module.exports = {
  streamBastPdf,
}
