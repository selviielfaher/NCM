const PDFDocument = require('pdfkit')
const ExcelJS = require('exceljs')
const { pipeWithLetterhead } = require('../../utils/pdfLetterhead')

const formatDateId = value => {
  if (!value)
    return '-'
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(value))
}

const formatSnapshotText = snapshot => {
  if (!snapshot || !Array.isArray(snapshot.metrics) || !snapshot.metrics.length)
    return '-'
  return snapshot.metrics.map(m => `${m.label}: ${m.formattedValue}`).join(' | ')
}

const statusLabel = status => {
  if (status === 'reviewed')
    return 'Direview'
  if (status === 'draft')
    return 'Draft'
  if (status === 'missing')
    return 'Belum Lapor'
  return 'Menunggu Review'
}

const streamReportsExcel = async (res, { reports, compliance, filters = {} }) => {
  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'NIRTARA Company Management'
  workbook.created = new Date()

  // Sheet 1: Laporan Kerja Divisi
  const sheet = workbook.addWorksheet('Laporan Kerja Divisi')
  sheet.columns = [
    { header: 'No. Report', key: 'reportNumber', width: 16 },
    { header: 'Karyawan', key: 'employeeName', width: 24 },
    { header: 'Divisi', key: 'department', width: 14 },
    { header: 'Tipe', key: 'reportType', width: 10 },
    { header: 'Periode Mulai', key: 'periodStart', width: 14 },
    { header: 'Periode Selesai', key: 'periodEnd', width: 14 },
    { header: 'Ringkasan Sistem (Auto)', key: 'systemSnapshot', width: 42 },
    { header: 'Capaian Utama', key: 'achievements', width: 40 },
    { header: 'Pekerjaan Selesai', key: 'tasksCompleted', width: 35 },
    { header: 'Kendala / Blockers', key: 'blockers', width: 28 },
    { header: 'Rencana Berikutnya', key: 'nextPlan', width: 28 },
    { header: 'Status', key: 'status', width: 16 },
    { header: 'Rating', key: 'rating', width: 10 },
    { header: 'Catatan Review', key: 'reviewNote', width: 28 },
  ]

  const headerRow = sheet.getRow(1)
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } }
  headerRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4F46E5' } }

  for (const r of reports) {
    sheet.addRow({
      reportNumber: r.reportNumber,
      employeeName: r.employeeId?.fullName || '-',
      department: String(r.department || '').toUpperCase(),
      reportType: String(r.reportType || '').toUpperCase(),
      periodStart: formatDateId(r.periodStart),
      periodEnd: formatDateId(r.periodEnd),
      systemSnapshot: formatSnapshotText(r.systemSnapshot),
      achievements: r.achievements || '',
      tasksCompleted: (r.tasksCompleted || []).join('; '),
      blockers: r.blockers || '-',
      nextPlan: r.nextPlan || '-',
      status: statusLabel(r.status),
      rating: r.rating ? `${r.rating} / 5` : '-',
      reviewNote: r.reviewNote || '-',
    })
  }

  sheet.eachRow((row, idx) => {
    if (idx > 1)
      row.alignment = { vertical: 'top', wrapText: true }
  })

  // Sheet 2: Kepatuhan Pelaporan (jika tersedia)
  if (compliance && Array.isArray(compliance.departments)) {
    const compSheet = workbook.addWorksheet('Kepatuhan Pelaporan')
    compSheet.columns = [
      { header: 'Divisi', key: 'department', width: 18 },
      { header: 'Total Karyawan', key: 'totalEmployees', width: 16 },
      { header: 'Sudah Submit', key: 'submittedCount', width: 15 },
      { header: 'Sudah Direview', key: 'reviewedCount', width: 16 },
      { header: 'Draft', key: 'draftCount', width: 12 },
      { header: 'Belum Lapor', key: 'missingCount', width: 14 },
      { header: 'Kepatuhan (%)', key: 'complianceRate', width: 16 },
    ]
    const compHeader = compSheet.getRow(1)
    compHeader.font = { bold: true, color: { argb: 'FFFFFFFF' } }
    compHeader.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F766E' } }

    for (const d of compliance.departments) {
      compSheet.addRow({
        department: String(d.department || '').toUpperCase(),
        totalEmployees: d.totalEmployees,
        submittedCount: d.submittedCount,
        reviewedCount: d.reviewedCount,
        draftCount: d.draftCount,
        missingCount: d.missingCount,
        complianceRate: `${d.complianceRate}%`,
      })
    }

    compSheet.addRow({})
    compSheet.addRow({ department: 'DETAIL BELUM LAPOR / DRAFT' }).font = { bold: true }
    for (const emp of compliance.employees.filter(e => e.complianceStatus === 'missing' || e.complianceStatus === 'draft')) {
      compSheet.addRow({
        department: String(emp.department || '').toUpperCase(),
        totalEmployees: emp.employeeNumber,
        submittedCount: emp.fullName,
        reviewedCount: emp.position,
        draftCount: statusLabel(emp.complianceStatus),
      })
    }
  }

  const stamp = filters.periodStart ? String(filters.periodStart).slice(0, 10) : new Date().toISOString().slice(0, 10)
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  res.setHeader('Content-Disposition', `attachment; filename="laporan-divisi-${stamp}.xlsx"`)

  await workbook.xlsx.write(res)
  res.end()
}

const streamReportsPdf = (res, { reports, compliance, filters = {} }) => {
  const stamp = filters.periodStart ? String(filters.periodStart).slice(0, 10) : new Date().toISOString().slice(0, 10)
  res.setHeader('Content-Type', 'application/pdf')
  res.setHeader('Content-Disposition', `attachment; filename="laporan-divisi-${stamp}.pdf"`)

  const doc = new PDFDocument({ size: 'A4', margins: { top: 108, bottom: 75, left: 40, right: 40 } })
  pipeWithLetterhead(doc, res)

  // Header di bawah kop surat
  doc.fontSize(15).font('Helvetica-Bold').fillColor('#111827').text('REKAP LAPORAN KERJA DIVISI', 40, 108)
  doc.fontSize(9).font('Helvetica').fillColor('#6B7280')
    .text(`Dicetak: ${formatDateId(new Date())} | Filter Divisi: ${filters.department ? filters.department.toUpperCase() : 'SEMUA'} | Tipe: ${filters.reportType ? filters.reportType.toUpperCase() : 'SEMUA'}`, 40, 128)

  doc.moveTo(40, 144).lineTo(555, 144).strokeColor('#D1D5DB').stroke()
  let y = 156

  // Compliance Summary Box (jika ada)
  if (compliance && compliance.summary) {
    doc.fontSize(11).font('Helvetica-Bold').fillColor('#111827').text('Ringkasan Kepatuhan Pelaporan', 40, y)
    y += 16
    const s = compliance.summary
    doc.fontSize(9).font('Helvetica').fillColor('#374151').text(
      `Total Karyawan Aktif: ${s.totalEmployees}  |  Sudah Submit: ${s.submittedCount} (${s.complianceRate}%)  |  Direview: ${s.reviewedCount}  |  Draft: ${s.draftCount}  |  Belum Lapor: ${s.missingCount}`,
      40,
      y,
      { width: 515 },
    )
    y += 20

    for (const d of compliance.departments) {
      if (y > 690) {
        doc.addPage()
        y = 108
      }
      doc.fontSize(8.5).font('Helvetica').fillColor('#4B5563').text(
        `• ${String(d.department).toUpperCase()}: ${d.submittedCount}/${d.totalEmployees} submit (${d.complianceRate}%), ${d.reviewedCount} direview, ${d.missingCount} belum lapor`,
        48,
        y,
      )
      y += 13
    }
    y += 8
    doc.moveTo(40, y).lineTo(555, y).strokeColor('#E5E7EB').stroke()
    y += 12
  }

  // Detail Laporan
  doc.fontSize(11).font('Helvetica-Bold').fillColor('#111827').text(`Daftar Laporan (${reports.length} dokumen)`, 40, y)
  y += 18

  if (!reports.length) {
    doc.fontSize(9.5).font('Helvetica').fillColor('#6B7280').text('Tidak ada laporan kerja yang sesuai dengan filter.', 40, y)
  }

  for (const r of reports) {
    if (y > 650) {
      doc.addPage()
      y = 108
    }

    const empName = r.employeeId?.fullName || '-'
    const dept = String(r.department || '').toUpperCase()
    const type = String(r.reportType || '').toUpperCase()
    const period = `${formatDateId(r.periodStart)} — ${formatDateId(r.periodEnd)}`

    doc.fontSize(10).font('Helvetica-Bold').fillColor('#1F2937')
      .text(`${r.reportNumber} | ${empName} (${dept}) — ${type}`, 40, y, { width: 380 })
    doc.fontSize(8.5).font('Helvetica-Bold').fillColor(r.status === 'reviewed' ? '#059669' : '#D97706')
      .text(`${statusLabel(r.status)}${r.rating ? ` ★ ${r.rating}/5` : ''}`, 430, y, { align: 'right', width: 125 })
    y += 14

    doc.fontSize(8.5).font('Helvetica').fillColor('#6B7280').text(`Periode: ${period}`, 40, y)
    y += 12

    const snap = formatSnapshotText(r.systemSnapshot)
    if (snap !== '-') {
      doc.fontSize(8.5).font('Helvetica-Bold').fillColor('#4F46E5').text(`Metrik Sistem: ${snap}`, 40, y, { width: 515 })
      y = doc.y + 4
    }

    doc.fontSize(9).font('Helvetica').fillColor('#111827').text(`Capaian: ${r.achievements || '-'}`, 40, y, { width: 515 })
    y = doc.y + 3

    if (r.blockers) {
      doc.fontSize(8.5).font('Helvetica').fillColor('#DC2626').text(`Kendala: ${r.blockers}`, 40, y, { width: 515 })
      y = doc.y + 3
    }
    if (r.nextPlan) {
      doc.fontSize(8.5).font('Helvetica').fillColor('#374151').text(`Rencana: ${r.nextPlan}`, 40, y, { width: 515 })
      y = doc.y + 3
    }
    if (r.reviewNote) {
      doc.fontSize(8.5).font('Helvetica-Oblique').fillColor('#047857').text(`Catatan Review: ${r.reviewNote}`, 40, y, { width: 515 })
      y = doc.y + 3
    }

    y += 6
    doc.moveTo(40, y).lineTo(555, y).strokeColor('#F3F4F6').stroke()
    y += 10
  }

  doc.end()
}

module.exports = {
  streamReportsExcel,
  streamReportsPdf,
}
