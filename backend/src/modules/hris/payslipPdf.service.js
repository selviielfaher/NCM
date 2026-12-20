const PDFDocument = require('pdfkit')
const { pipeWithLetterhead } = require('../../utils/pdfLetterhead')

const fmtRp = val => `Rp ${Number(val || 0).toLocaleString('id-ID')}`

const streamPayslipPdf = (res, item) => {
  const doc = new PDFDocument({ size: 'A4', margins: { top: 108, bottom: 75, left: 45, right: 45 } })
  const emp = item.employeeId || {}
  const pr = item.payrollId || {}

  res.setHeader('Content-Type', 'application/pdf')
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="Slip-Gaji-${emp.employeeNumber || 'EMP'}-${pr.period || 'period'}.pdf"`,
  )
  pipeWithLetterhead(doc, res)

  // Header di bawah kop surat
  doc.fontSize(14).font('Helvetica-Bold').fillColor('#1E293B').text('SLIP GAJI KARYAWAN (CONFIDENTIAL)', 45, 108)
  doc.fontSize(10).font('Helvetica-Bold').fillColor('#0F172A')
    .text(`Periode: ${pr.period || '-'}`, 350, 108, { align: 'right', width: 200 })
  doc.font('Helvetica').text(`No. Batch: ${pr.payrollNumber || '-'}`, 350, 124, { align: 'right', width: 200 })

  doc.moveTo(45, 144).lineTo(550, 144).strokeColor('#CBD5E1').stroke()

  // Info Karyawan
  let y = 158
  doc.fontSize(10).font('Helvetica-Bold').fillColor('#0F172A').text('Informasi Karyawan', 45, y)
  y += 18
  doc.font('Helvetica').fillColor('#334155')
  doc.text(`NIP / Nama      : ${emp.employeeNumber || '-'} / ${emp.fullName || '-'}`, 45, y)
  doc.text(`Bank / Rekening : ${emp.bankName || '-'} ${emp.bankAccountNumber || ''}`, 310, y)
  y += 16
  doc.text(`Divisi / Jabatan: ${(emp.department || '-').toUpperCase()} — ${emp.position || '-'}`, 45, y)
  doc.text(`Status PTKP     : ${emp.ptkpStatus || 'TK/0'}`, 310, y)

  y += 28
  doc.moveTo(45, y).lineTo(550, y).strokeColor('#CBD5E1').stroke()
  y += 16

  // Two columns: Earnings & Deductions
  const leftX = 45
  const rightX = 310
  let yLeft = y
  let yRight = y

  doc.fontSize(11).font('Helvetica-Bold').fillColor('#0F766E').text('PENDAPATAN (+)', leftX, yLeft)
  doc.fillColor('#B91C1C').text('POTONGAN (-)', rightX, yRight)
  yLeft += 20
  yRight += 20

  const earnings = [
    ['Gaji Pokok', item.baseSalary],
    ['Tunjangan Tetap', item.fixedAllowance],
    ['Tunjangan Site (Onsite)', item.siteAllowanceTotal],
    ['Lembur (Overtime)', item.overtimePay],
    ['Komisi Proyek', item.commissionTotal],
    ['Pendapatan Lainnya', item.otherEarnings],
  ]

  const deductions = [
    ['Potongan Kasbon', item.cashAdvanceDeduction],
    ['Potongan Unpaid Leave', item.unpaidLeaveDeduction],
    ['BPJS Kesehatan & TK', item.bpjsDeduction],
    ['Pajak PPh 21', item.taxPph21],
    ['Potongan Lainnya', item.otherDeductions],
  ]

  doc.fontSize(9.5).font('Helvetica').fillColor('#1E293B')
  for (const [label, amount] of earnings) {
    doc.text(label, leftX, yLeft)
    doc.text(fmtRp(amount), leftX + 130, yLeft, { width: 110, align: 'right' })
    yLeft += 18
  }

  for (const [label, amount] of deductions) {
    doc.text(label, rightX, yRight)
    doc.text(fmtRp(amount), rightX + 130, yRight, { width: 110, align: 'right' })
    yRight += 18
  }

  y = Math.max(yLeft, yRight) + 12
  doc.moveTo(45, y).lineTo(550, y).strokeColor('#CBD5E1').stroke()
  y += 12

  doc.fontSize(10).font('Helvetica-Bold').fillColor('#0F172A')
  doc.text('Total Pendapatan (Gross)', leftX, y)
  doc.text(fmtRp(item.grossPay), leftX + 130, y, { width: 110, align: 'right' })
  doc.text('Total Potongan', rightX, y)
  doc.text(fmtRp(item.totalDeductions), rightX + 130, y, { width: 110, align: 'right' })

  y += 28
  doc.rect(45, y, 505, 36).fill('#F1F5F9')
  doc.fontSize(13).font('Helvetica-Bold').fillColor('#0F172A')
    .text('GAJI BERSIH DITERIMA (TAKE HOME PAY)', 58, y + 11)
  doc.fillColor('#047857')
    .text(fmtRp(item.netPay), 350, y + 11, { width: 188, align: 'right' })

  y += 56
  if (item.notes) {
    doc.fontSize(9).font('Helvetica').fillColor('#475569').text(`Catatan: ${item.notes}`, 45, y)
    y += 22
  }

  doc.fontSize(8.5).fillColor('#64748B')
    .text('Dokumen ini diterbitkan secara elektronik oleh sistem NIRTARA Company Management (NCM) dan sah tanpa tanda tangan basah.', 45, y + 20)

  doc.end()
}

module.exports = {
  streamPayslipPdf,
}
