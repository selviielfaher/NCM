const fs = require('fs')
const path = require('path')
const PDFDocument = require('pdfkit')
const { PDFDocument: PdfLibDocument } = require('pdf-lib')
const env = require('../../config/env')
const logger = require('../../utils/logger')

const PAGE_W = 595.28
const PAGE_H = 841.89
const MARGIN_X = 48
const CONTENT_W = PAGE_W - MARGIN_X * 2 // 499.28
const LETTER_TOP_Y = 122
const LETTER_BOTTOM_Y = 768

const COMPANY = {
  brand: 'NIRTARA',
  trademark: 'TM',
  legalName: 'PT Nirwana Tirta Nusantara',
  addressLine1: 'Jl. Ciliwung 131, Pondok Rajeg',
  addressLine2: 'Cibinong, Kabupaten Bogor 16914',
  website: 'https://nirtara.com',
  phone: '+62 812-1688-7806',
  defaultEmail: 'info@nirtara.id',
  defaultCity: 'Cibinong',
  defaultRole: 'Product Representative',
}

const COLORS = {
  greenDark: '#0E7C3A',
  greenMid: '#249E48',
  greenBright: '#43B74B',
  greenSoft: '#6AC35A',
  amber: '#F4B41A',
  textDark: '#111827',
  textBody: '#1F2937',
  textMuted: '#6B7280',
  textLight: '#9CA3AF',
  border: '#374151',
}

const formatNumber = amount => {
  const num = Number(amount) || 0
  return new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 0,
  }).format(Math.round(num))
}

const formatRupiahId = amount => {
  const num = Number(amount) || 0
  return `Rp ${new Intl.NumberFormat('id-ID', {
    maximumFractionDigits: 0,
  }).format(Math.round(num))}`
}

const formatIsoDate = value => {
  if (!value)
    return '-'
  const d = new Date(value)
  if (Number.isNaN(d.getTime()))
    return '-'
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

const calcValidDays = (issueDate, validUntil) => {
  if (!issueDate || !validUntil)
    return 14
  const start = new Date(issueDate)
  const end = new Date(validUntil)
  const diff = Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24))
  return diff > 0 ? diff : 14
}

const resolveUploadPdfPath = rawUrl => {
  if (!rawUrl || typeof rawUrl !== 'string')
    return null
  const trimmed = rawUrl.trim()
  if (!trimmed.startsWith('/uploads/') || !trimmed.toLowerCase().endsWith('.pdf'))
    return null

  const baseDir = path.resolve(__dirname, '../../..', env.uploadDir)
  const relative = trimmed.replace(/^\/uploads\//, '')
  const candidate = path.resolve(baseDir, relative)

  if (!candidate.startsWith(baseDir + path.sep))
    return null
  if (!fs.existsSync(candidate))
    return null

  return candidate
}

/**
 * Draw crisp vector NIRTARA hexagonal node logo
 */
const drawNirtaraLogo = (doc, x, y, size = 44) => {
  const cx = x + size / 2
  const cy = y + size / 2
  const r = size * 0.48

  const pts = []
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 180) * (60 * i - 90)
    pts.push([cx + r * Math.cos(angle), cy + r * Math.sin(angle)])
  }

  const inner = [
    [cx - r * 0.35, cy - r * 0.2],
    [cx + r * 0.22, cy - r * 0.38],
    [cx + r * 0.42, cy + r * 0.16],
    [cx - r * 0.1, cy + r * 0.45],
  ]

  doc.save()
  doc.polygon(...pts).fillAndStroke('#7AD36C', COLORS.greenDark)
  doc.polygon(pts[0], pts[1], inner[1], inner[0]).fill('#A6E48F')
  doc.polygon(pts[2], pts[3], inner[2], inner[1]).fill('#4DBD5B')
  doc.polygon(pts[3], pts[4], inner[3], inner[2]).fill(COLORS.amber)
  doc.polygon(pts[4], pts[5], inner[0], inner[3]).fill('#88D872')

  doc.lineWidth(1).strokeColor(COLORS.greenDark)
  doc.polygon(...pts).stroke()
  doc.moveTo(pts[0][0], pts[0][1]).lineTo(inner[0][0], inner[0][1]).stroke()
  doc.moveTo(pts[1][0], pts[1][1]).lineTo(inner[1][0], inner[1][1]).stroke()
  doc.moveTo(pts[2][0], pts[2][1]).lineTo(inner[2][0], inner[2][1]).stroke()
  doc.moveTo(pts[3][0], pts[3][1]).lineTo(inner[3][0], inner[3][1]).stroke()
  doc.moveTo(pts[4][0], pts[4][1]).lineTo(inner[3][0], inner[3][1]).stroke()
  doc.moveTo(pts[5][0], pts[5][1]).lineTo(inner[0][0], inner[0][1]).stroke()
  doc.moveTo(inner[0][0], inner[0][1]).lineTo(inner[1][0], inner[1][1]).stroke()
  doc.moveTo(inner[1][0], inner[1][1]).lineTo(inner[2][0], inner[2][1]).stroke()
  doc.moveTo(inner[2][0], inner[2][1]).lineTo(inner[3][0], inner[3][1]).stroke()
  doc.moveTo(inner[3][0], inner[3][1]).lineTo(inner[0][0], inner[0][1]).stroke()
  doc.restore()

  doc.save()
  doc.font('Helvetica-Bold').fontSize(17).fillColor(COLORS.textDark)
    .text(COMPANY.brand, x + size + 10, y + size * 0.30, { lineBreak: false })
  const brandW = doc.widthOfString(COMPANY.brand)
  doc.font('Helvetica-Bold').fontSize(7.5).fillColor(COLORS.textDark)
    .text(COMPANY.trademark, x + size + 11 + brandW, y + size * 0.25, { lineBreak: false })
  doc.restore()
}

/**
 * Draw decorative circuit board lines on top-right corner
 */
const drawTopRightCircuit = (doc, colorful = true) => {
  doc.save()
  const c1 = colorful ? COLORS.amber : '#B0B7C3'
  const c2 = colorful ? COLORS.greenSoft : '#9CA3AF'
  const stripeColor = colorful ? '#69C655' : '#6B7280'

  doc.lineWidth(0.9)
  doc.strokeColor(c1)
  doc.moveTo(310, 22).lineTo(395, 22).lineTo(418, 4).lineTo(465, 4).stroke()
  doc.moveTo(332, 34).lineTo(445, 34).lineTo(468, 16).lineTo(595, 16).stroke()
  doc.moveTo(286, 48).lineTo(395, 48).lineTo(415, 32).stroke()
  doc.moveTo(368, 60).lineTo(448, 60).lineTo(475, 38).lineTo(595, 38).stroke()

  doc.strokeColor(c2)
  doc.moveTo(410, 56).lineTo(510, 56).lineTo(535, 34).lineTo(595, 34).stroke()
  doc.moveTo(445, 72).lineTo(532, 72).lineTo(558, 52).lineTo(595, 52).stroke()
  doc.moveTo(505, 86).lineTo(570, 86).lineTo(595, 70).stroke()

  for (const [nx, ny] of [[310, 22], [395, 22], [332, 34], [286, 48], [368, 60], [448, 60]]) {
    doc.circle(nx, ny, 2.6).fillAndStroke('#FFFFFF', c1)
    doc.circle(nx, ny, 1.3).fill(c1)
  }

  for (const [nx, ny] of [[410, 56], [510, 56], [535, 34], [445, 72], [532, 72], [558, 52], [505, 86]]) {
    doc.circle(nx, ny, 2.8).fillAndStroke('#FFFFFF', c2)
    doc.circle(nx, ny, 1.4).fill(c2)
  }

  doc.fillColor(stripeColor)
  const stripeY = colorful ? 4 : 74
  const stripeStartX = colorful ? 518 : 532
  for (let i = 0; i < 6; i++) {
    const sx = stripeStartX + i * 10
    doc.polygon(
      [sx, stripeY + 8],
      [sx + 5, stripeY + 8],
      [sx + 9, stripeY],
      [sx + 4, stripeY],
    ).fill(stripeColor)
  }

  doc.restore()
}

const drawLetterHeader = (doc, { isFirstPage, dateStr, docNumber }) => {
  drawNirtaraLogo(doc, MARGIN_X, 34, 42)
  drawTopRightCircuit(doc, isFirstPage)

  doc.save()
  doc.font('Helvetica').fontSize(9.2).fillColor(COLORS.textDark)
    .text(dateStr, 250, 92, { width: 120, align: 'right', lineBreak: false })
    .text(`No: ${docNumber}`, 378, 92, { width: 170, align: 'right', lineBreak: false })
  doc.restore()
}

const drawLetterFooter = (doc, { isFirstPage }) => {
  const yTop = PAGE_H - 54
  doc.save()

  doc.rect(0, PAGE_H - 12, PAGE_W, 12).fill(COLORS.greenMid)

  if (isFirstPage) {
    doc.polygon(
      [0, yTop],
      [212, yTop],
      [246, PAGE_H - 12],
      [0, PAGE_H - 12],
    ).fill(COLORS.greenDark)

    doc.polygon(
      [536, yTop + 14],
      [564, PAGE_H - 12],
      [PAGE_W, PAGE_H - 12],
      [PAGE_W, yTop + 14],
    ).fill(COLORS.greenBright)

    doc.polygon(
      [554, yTop + 2],
      [PAGE_W, yTop + 2],
      [PAGE_W, yTop + 22],
      [540, yTop + 22],
    ).fill(COLORS.amber)

    doc.font('Helvetica').fontSize(8.2).fillColor('#FFFFFF')
      .text(COMPANY.addressLine1, 22, yTop + 11, { width: 190, lineBreak: false })
      .text(COMPANY.addressLine2, 22, yTop + 23, { width: 190, lineBreak: false })

    doc.circle(272, yTop + 18, 6.5).fill(COLORS.greenDark)
    doc.font('Helvetica-Bold').fontSize(6.5).fillColor('#FFFFFF').text('W', 268.6, yTop + 15.2, { lineBreak: false })
    doc.font('Helvetica').fontSize(8.6).fillColor(COLORS.greenDark)
      .text(COMPANY.website, 283, yTop + 14, { lineBreak: false })

    doc.circle(418, yTop + 18, 6.5).fill(COLORS.greenDark)
    doc.font('Helvetica-Bold').fontSize(6.5).fillColor('#FFFFFF').text('T', 415.7, yTop + 15.2, { lineBreak: false })
    doc.font('Helvetica').fontSize(8.6).fillColor(COLORS.greenDark)
      .text(COMPANY.phone, 429, yTop + 14, { lineBreak: false })
  } else {
    doc.polygon(
      [0, yTop],
      [205, yTop],
      [238, PAGE_H - 12],
      [0, PAGE_H - 12],
    ).fill(COLORS.greenDark)

    doc.polygon(
      [212, yTop + 14],
      [350, yTop + 14],
      [318, PAGE_H - 12],
      [238, PAGE_H - 12],
    ).fill(COLORS.amber)

    doc.polygon(
      [350, yTop + 14],
      [462, yTop + 14],
      [430, PAGE_H - 12],
      [318, PAGE_H - 12],
    ).fill(COLORS.greenSoft)

    doc.polygon(
      [462, yTop + 14],
      [PAGE_W, yTop + 14],
      [PAGE_W, PAGE_H - 12],
      [430, PAGE_H - 12],
    ).fill(COLORS.greenMid)

    doc.font('Helvetica').fontSize(8.2).fillColor('#FFFFFF')
      .text(COMPANY.addressLine1, 22, yTop + 11, { width: 185, lineBreak: false })
      .text(COMPANY.addressLine2, 22, yTop + 23, { width: 185, lineBreak: false })
  }

  doc.restore()
}

const drawQuotationTableHeader = (doc, y) => {
  const colNoX = MARGIN_X
  const colNoW = 34
  const colDescX = colNoX + colNoW
  const colDescW = 365
  const colPriceX = colDescX + colDescW
  const colPriceW = CONTENT_W - colNoW - colDescW
  const h = 24

  doc.save()
  doc.lineWidth(0.75).strokeColor(COLORS.border)
  doc.rect(MARGIN_X, y, CONTENT_W, h).stroke()
  doc.moveTo(colDescX, y).lineTo(colDescX, y + h).stroke()
  doc.moveTo(colPriceX, y).lineTo(colPriceX, y + h).stroke()

  doc.font('Helvetica-Bold').fontSize(9.5).fillColor(COLORS.textDark)
    .text('No', colNoX, y + 7, { width: colNoW, align: 'center', lineBreak: false })
    .text('Deskripsi', colDescX + 8, y + 7, { width: colDescW - 16, lineBreak: false })
    .text('Harga', colPriceX, y + 7, { width: colPriceW, align: 'center', lineBreak: false })
  doc.restore()

  return {
    nextY: y + h,
    colNoX,
    colNoW,
    colDescX,
    colDescW,
    colPriceX,
    colPriceW,
  }
}

const splitWrappedLines = (doc, text, width, fontName = 'Helvetica', fontSize = 8.3) => {
  if (!text)
    return []
  doc.font(fontName).fontSize(fontSize)
  const rawLines = String(text).replace(/\r\n/g, '\n').split('\n')
  const result = []

  for (const rawLine of rawLines) {
    const leadingSpaces = (rawLine.match(/^(\s*)/)?.[1] || '').replace(/\t/g, '  ')
    const trimmed = rawLine.trim()
    if (!trimmed) {
      result.push('')
      continue
    }

    const words = trimmed.split(/\s+/)
    let current = leadingSpaces
    for (const word of words) {
      const candidate = current.trim() ? `${current} ${word}` : `${leadingSpaces}${word}`
      if (doc.widthOfString(candidate) <= width) {
        current = candidate
      } else {
        if (current.trim())
          result.push(current)
        current = `${leadingSpaces}${word}`
      }
    }
    if (current.trim())
      result.push(current)
  }

  return result
}

const renderOfferingLetterBuffer = quotation =>
  new Promise((resolve, reject) => {
    const chunks = []
    const doc = new PDFDocument({
      size: 'A4',
      margin: 0,
      bufferPages: true,
      info: {
        Title: `Quotation ${quotation.quotationNumber || ''}`,
        Author: COMPANY.legalName,
        Subject: quotation.subject || 'Commercial Offering Letter',
      },
    })

    doc.on('data', chunk => chunks.push(chunk))
    doc.on('end', () => resolve(Buffer.concat(chunks)))
    doc.on('error', reject)

    const client = quotation.clientId || {}
    const lead = quotation.leadId || {}
    const owner = quotation.ownerId || {}
    const primaryContact = (client.contacts || []).find(c => c.isPrimary) || (client.contacts || [])[0] || null

    const docCity = quotation.documentCity || COMPANY.defaultCity
    const dateStr = `${docCity}, ${formatIsoDate(quotation.issueDate)};`
    const docNumber = quotation.quotationNumber || '-'

    const attentionTo = quotation.attentionTo || primaryContact?.name || ''
    const subject = quotation.subject || `Penawaran ${lead.title || 'Sistem NIRTARA'}`
    const projectTitle = lead.title || subject.replace(/^Penawaran\s+/i, '')
    const projectLocation = quotation.projectLocation || client.city || 'Indonesia'

    let letterPageCount = 1
    const addLetterPage = () => {
      doc.addPage()
      letterPageCount += 1
      drawLetterHeader(doc, { isFirstPage: false, dateStr, docNumber })
      drawLetterFooter(doc, { isFirstPage: false })
      return LETTER_TOP_Y
    }

    drawLetterHeader(doc, { isFirstPage: true, dateStr, docNumber })
    drawLetterFooter(doc, { isFirstPage: true })

    let y = LETTER_TOP_Y

    doc.font('Helvetica').fontSize(9.5).fillColor(COLORS.textDark)
      .text('Kepada Yth.,', MARGIN_X, y)
    y += 16

    doc.font('Helvetica-Bold').fontSize(10).fillColor(COLORS.textDark)
      .text(client.companyName || '-', MARGIN_X, y, { width: CONTENT_W })
    y = doc.y + 1

    if (attentionTo) {
      doc.font('Helvetica').fontSize(9.5).fillColor(COLORS.textDark)
        .text(`attn.: ${attentionTo}`, MARGIN_X, y, { width: CONTENT_W })
      y = doc.y + 1
    }

    y += 10
    doc.font('Helvetica-BoldOblique').fontSize(9.5).fillColor(COLORS.textDark)
      .text(`Perihal: ${subject}`, MARGIN_X, y, { width: CONTENT_W })
    y = doc.y + 12

    doc.font('Helvetica').fontSize(9.5).fillColor(COLORS.textDark)
      .text('Dengan hormat,', MARGIN_X, y)
    y = doc.y + 8

    const introText = `Bersama surat ini kami mengajukan penawaran harga untuk pekerjaan ${projectTitle} di ${projectLocation}, berikut adalah uraian penawaran kami dengan spesifikasi teknis terlampir:`
    doc.font('Helvetica').fontSize(9.2).fillColor(COLORS.textDark)
      .text(introText, MARGIN_X, y, { width: CONTENT_W, lineGap: 2 })
    y = doc.y + 14

    let table = drawQuotationTableHeader(doc, y)
    y = table.nextY

    const items = quotation.items || []
    const descTextW = 248
    const metaRightX = table.colDescX + table.colDescW - 108
    const metaRightW = 100
    const lineH = 11.2

    let totalBarang = 0
    let totalJasa = 0

    for (let i = 0; i < items.length; i++) {
      const item = items[i]
      const isService = item.itemType === 'service'
      if (isService)
        totalJasa += Number(item.lineTotal) || 0
      else
        totalBarang += Number(item.lineTotal) || 0

      const sku = item.sku || (item.itemId && typeof item.itemId === 'object' ? item.itemId.sku : '') || ''
      const headerLines = []
      if (sku)
        headerLines.push({ text: sku })
      headerLines.push({ text: item.name || '-' })

      const descLines = splitWrappedLines(doc, item.description || '', descTextW, 'Helvetica', 8.3)
        .map(text => ({ text }))

      const allLeftLines = [...headerLines, ...descLines]
      const qtyLabel = `${formatNumber(item.unitPrice)} x${item.qty}`
      const typeLabel = isService ? 'Jasa' : 'Barang'
      const discountLabel = item.discountPercent > 0 ? `Disc ${item.discountPercent}%` : ''

      const minFirstChunkLines = Math.max(headerLines.length + 1, discountLabel ? 3 : 2)
      if (y + minFirstChunkLines * lineH + 14 > LETTER_BOTTOM_Y) {
        y = addLetterPage()
        table = drawQuotationTableHeader(doc, y)
        y = table.nextY
      }

      let lineIdx = 0
      let isFirstSlice = true

      while (lineIdx < allLeftLines.length || isFirstSlice) {
        const availH = LETTER_BOTTOM_Y - y - 12
        const maxLinesHere = Math.max(1, Math.floor(availH / lineH))
        const slice = allLeftLines.slice(lineIdx, lineIdx + maxLinesHere)
        const neededLines = isFirstSlice
          ? Math.max(slice.length, discountLabel ? 3 : 2)
          : Math.max(1, slice.length)
        const rowH = neededLines * lineH + 12

        doc.save()
        doc.lineWidth(0.7).strokeColor(COLORS.border)
        doc.rect(MARGIN_X, y, CONTENT_W, rowH).stroke()
        doc.moveTo(table.colDescX, y).lineTo(table.colDescX, y + rowH).stroke()
        doc.moveTo(table.colPriceX, y).lineTo(table.colPriceX, y + rowH).stroke()
        doc.restore()

        let textY = y + 6
        if (isFirstSlice) {
          doc.font('Helvetica').fontSize(8.8).fillColor(COLORS.textDark)
            .text(String(i + 1), table.colNoX, textY, { width: table.colNoW, align: 'center', lineBreak: false })

          doc.font('Helvetica').fontSize(8.5).fillColor(COLORS.textDark)
            .text(qtyLabel, metaRightX, textY, { width: metaRightW, align: 'right', lineBreak: false })
            .text(typeLabel, metaRightX, textY + lineH, { width: metaRightW, align: 'right', lineBreak: false })

          if (discountLabel) {
            doc.font('Helvetica').fontSize(7.6).fillColor(COLORS.textMuted)
              .text(discountLabel, metaRightX, textY + lineH * 2, { width: metaRightW, align: 'right', lineBreak: false })
          }

          doc.font('Helvetica').fontSize(8.8).fillColor(COLORS.textDark)
            .text(formatNumber(item.lineTotal), table.colPriceX + 4, textY, {
              width: table.colPriceW - 10,
              align: 'right',
              lineBreak: false,
            })
        }

        doc.font('Helvetica').fontSize(8.3).fillColor(COLORS.textDark)
        for (const l of slice) {
          if (l.text) {
            doc.text(l.text, table.colDescX + 8, textY, {
              width: descTextW + 10,
              lineBreak: false,
            })
          }
          textY += lineH
        }

        y += rowH
        lineIdx += slice.length
        isFirstSlice = false

        if (lineIdx < allLeftLines.length) {
          y = addLetterPage()
          table = drawQuotationTableHeader(doc, y)
          y = table.nextY
        }
      }
    }

    const summaryRows = [
      { label: 'Total Barang', value: formatNumber(totalBarang), bold: true },
      { label: 'Total Jasa', value: formatNumber(totalJasa), bold: true },
    ]

    if (Number(quotation.discountAmount) > 0)
      summaryRows.push({ label: 'Diskon', value: `- ${formatNumber(quotation.discountAmount)}`, bold: false })

    const taxableBase = Math.max(0, (Number(quotation.subtotal) || 0) - (Number(quotation.discountAmount) || 0))
    const taxRate = Number(quotation.taxPercent) || 0

    if (taxRate > 0 && quotation.isTaxInclusive) {
      summaryRows.push({
        label: `Grand Total (Incl. PPN ${taxRate}%)`,
        value: formatNumber(quotation.grandTotal),
        bold: true,
      })
    } else {
      summaryRows.push({
        label: 'Grand Total',
        value: formatNumber(taxableBase),
        bold: true,
      })
    }

    const summaryRowH = 22
    if (y + summaryRows.length * summaryRowH > LETTER_BOTTOM_Y) {
      y = addLetterPage()
      table = drawQuotationTableHeader(doc, y)
      y = table.nextY
    }

    for (const sRow of summaryRows) {
      doc.save()
      doc.lineWidth(0.7).strokeColor(COLORS.border)
      doc.rect(MARGIN_X, y, CONTENT_W, summaryRowH).stroke()
      doc.moveTo(table.colPriceX, y).lineTo(table.colPriceX, y + summaryRowH).stroke()

      doc.font(sRow.bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(9.1).fillColor(COLORS.textDark)
        .text(sRow.label, MARGIN_X, y + 6, { width: table.colNoW + table.colDescW - 10, align: 'right', lineBreak: false })
        .text(sRow.value, table.colPriceX + 4, y + 6, { width: table.colPriceW - 10, align: 'right', lineBreak: false })
      doc.restore()
      y += summaryRowH
    }

    y += 10
    const ensureSpace = neededH => {
      if (y + neededH > LETTER_BOTTOM_Y)
        y = addLetterPage()
    }

    ensureSpace(60)
    doc.font('Helvetica').fontSize(9.1).fillColor(COLORS.textDark)
    if (taxRate > 0) {
      if (quotation.isTaxInclusive) {
        doc.text(`1. Harga yang ditawarkan SUDAH termasuk PPN ${taxRate}%`, MARGIN_X, y, { width: CONTENT_W })
      } else {
        doc.text(
          `1. Harga yang ditawarkan BELUM termasuk PPN ${taxRate}% (${formatRupiahId(quotation.taxAmount)} — Total incl. PPN: ${formatRupiahId(quotation.grandTotal)})`,
          MARGIN_X,
          y,
          { width: CONTENT_W },
        )
      }
    } else {
      doc.text('1. Harga yang ditawarkan tidak dikenakan PPN.', MARGIN_X, y, { width: CONTENT_W })
    }
    y = doc.y + 3

    const paymentTermsText = (quotation.paymentTerms || '').trim()
    if (paymentTermsText) {
      const pLines = paymentTermsText.replace(/\r\n/g, '\n').split('\n').filter(l => l.trim())
      ensureSpace(pLines.length * 13 + 8)
      doc.font('Helvetica').fontSize(9.1).fillColor(COLORS.textDark)
        .text('2. Cara Pembayaran:', MARGIN_X, y, { width: 112 })
      let payY = y
      for (const pl of pLines) {
        doc.text(pl.trim(), MARGIN_X + 104, payY, { width: CONTENT_W - 104 })
        payY = doc.y + 1
      }
      y = Math.max(doc.y, payY) + 4
    }

    const extraTerms = (quotation.termsAndConditions || '').trim()
    if (extraTerms) {
      const termH = doc.heightOfString(extraTerms, { width: CONTENT_W - 16 })
      if (y + termH + 18 <= LETTER_BOTTOM_Y) {
        y += 4
        doc.font('Helvetica').fontSize(8.5).fillColor(COLORS.textBody)
          .text(extraTerms, MARGIN_X + 10, y, { width: CONTENT_W - 16, lineGap: 1.5 })
        y = doc.y + 6
      } else {
        y = addLetterPage()
        doc.font('Helvetica').fontSize(8.5).fillColor(COLORS.textBody)
          .text(extraTerms, MARGIN_X + 10, y, { width: CONTENT_W - 16, lineGap: 1.5 })
        y = doc.y + 8
      }
    }

    y += 8
    ensureSpace(150)

    doc.font('Helvetica').fontSize(9.2).fillColor(COLORS.textDark)
      .text('Demikianlah penawaran kami, dan atas kesempatan serta kepercayaan yang diberikan, kami ucapkan banyak terima kasih.', MARGIN_X, y, {
        width: CONTENT_W,
        lineGap: 2,
      })
    y = doc.y + 14

    doc.font('Helvetica').fontSize(9.5).fillColor(COLORS.textDark)
      .text('Hormat kami,', MARGIN_X, y)
      .text(COMPANY.legalName, MARGIN_X, doc.y + 2)
    y = doc.y + 50

    const repName = owner.name || 'Sales NIRTARA'
    const repEmail = owner.email || COMPANY.defaultEmail
    const repPhone = owner.phone || COMPANY.phone

    doc.font('Helvetica').fontSize(9.5).fillColor(COLORS.textDark)
      .text(repName, MARGIN_X, y, { underline: true })
      .text(COMPANY.defaultRole, MARGIN_X, doc.y + 1)
      .text(repEmail, MARGIN_X, doc.y + 1)
      .text(repPhone, MARGIN_X, doc.y + 1)

    y = doc.y + 18

    const validDays = calcValidDays(quotation.issueDate, quotation.validUntil)
    const disclaimer = `This commercial offering letter is generated automatically by system, and is valid for ${validDays} calendar days from the date listed above. If you have any queries or to confirm, please contact our representative for more detailed explanation. We look forward to participating with you.`
    ensureSpace(40)
    doc.font('Helvetica-Oblique').fontSize(8).fillColor(COLORS.textBody)
      .text(disclaimer, MARGIN_X, y, { width: CONTENT_W, lineGap: 1.5 })

    // Stamp exact page numbers onto offering letter pages
    for (let i = 0; i < letterPageCount; i++) {
      doc.switchToPage(i)
      const label = i === 0
        ? `Total Pages ${letterPageCount}`
        : `Page ${i + 1} of ${letterPageCount}`

      doc.save()
      doc.font('Helvetica').fontSize(9).fillColor(COLORS.textLight)
        .text(label, MARGIN_X, 92, { lineBreak: false })
      doc.restore()
    }

    doc.end()
  })

const mergeWithAttachmentPdf = async (letterBuffer, attachmentPath) => {
  const mergedPdf = await PdfLibDocument.load(letterBuffer)
  const attachmentBytes = fs.readFileSync(attachmentPath)
  const attachmentPdf = await PdfLibDocument.load(attachmentBytes)
  const copiedPages = await mergedPdf.copyPages(attachmentPdf, attachmentPdf.getPageIndices())
  for (const page of copiedPages)
    mergedPdf.addPage(page)

  const mergedBytes = await mergedPdf.save()
  return Buffer.from(mergedBytes)
}

const buildQuotationPdfBuffer = async (quotation, options = {}) => {
  const letterBuffer = await renderOfferingLetterBuffer(quotation)

  const shouldIncludeSolution = options.includeSolution !== undefined
    ? options.includeSolution
    : Boolean(quotation.includeSolutionAttachment)

  if (!shouldIncludeSolution || !quotation.solutionAttachmentUrl)
    return letterBuffer

  const attachmentPath = resolveUploadPdfPath(quotation.solutionAttachmentUrl)
  if (!attachmentPath) {
    logger.warn(`File lampiran PDF quotation tidak ditemukan: ${quotation.solutionAttachmentUrl}`)
    return letterBuffer
  }

  try {
    return await mergeWithAttachmentPdf(letterBuffer, attachmentPath)
  } catch (err) {
    logger.warn(`Gagal menggabungkan lampiran PDF (${quotation.solutionAttachmentUrl}): ${err.message}`)
    return letterBuffer
  }
}

const streamQuotationPdf = async (res, quotation, options = {}) => {
  const pdfBuffer = await buildQuotationPdfBuffer(quotation, options)
  const safeFilename = `${String(quotation.quotationNumber || 'quotation').replace(/[/\\?%*:|"<>]/g, '-')}.pdf`

  res.setHeader('Content-Type', 'application/pdf')
  res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}"`)
  res.setHeader('Content-Length', pdfBuffer.length)
  return res.end(pdfBuffer)
}

module.exports = {
  streamQuotationPdf,
  buildQuotationPdfBuffer,
  resolveUploadPdfPath,
}
