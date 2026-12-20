const fs = require('fs')
const path = require('path')
const { PDFDocument } = require('pdf-lib')

const LH1_PATH = path.resolve(__dirname, '../assets/letterhead-page1.pdf')
const LH2_PATH = path.resolve(__dirname, '../assets/letterhead-page2.pdf')

let cachedLh1Bytes = null
let cachedLh2Bytes = null

const getLetterheadBytes = () => {
  if (!cachedLh1Bytes)
    cachedLh1Bytes = fs.readFileSync(LH1_PATH)
  if (!cachedLh2Bytes)
    cachedLh2Bytes = fs.readFileSync(LH2_PATH)
  return { lh1Bytes: cachedLh1Bytes, lh2Bytes: cachedLh2Bytes }
}

const applyLetterheadToBuffer = async contentBuffer => {
  const { lh1Bytes, lh2Bytes } = getLetterheadBytes()
  const [contentPdf, lh1Pdf, lh2Pdf] = await Promise.all([
    PDFDocument.load(contentBuffer),
    PDFDocument.load(lh1Bytes),
    PDFDocument.load(lh2Bytes),
  ])

  const outPdf = await PDFDocument.create()
  const pages = contentPdf.getPages()

  const [lh1Embedded] = await outPdf.embedPages([lh1Pdf.getPage(0)])
  const [lh2Embedded] = await outPdf.embedPages([lh2Pdf.getPage(0)])

  for (let i = 0; i < pages.length; i++) {
    const srcPage = pages[i]
    const { width, height } = srcPage.getSize()
    const outPage = outPdf.addPage([width, height])

    const bg = i === 0 ? lh1Embedded : lh2Embedded
    outPage.drawPage(bg, { x: 0, y: 0, width, height })

    const [contentEmbedded] = await outPdf.embedPages([srcPage])
    outPage.drawPage(contentEmbedded, { x: 0, y: 0, width, height })
  }

  return Buffer.from(await outPdf.save())
}

const pipeWithLetterhead = (doc, res) => {
  const chunks = []
  doc.on('data', chunk => chunks.push(chunk))
  doc.on('end', async () => {
    try {
      const contentBuffer = Buffer.concat(chunks)
      const finalBuffer = await applyLetterheadToBuffer(contentBuffer)
      if (!res.headersSent)
        res.setHeader('Content-Length', finalBuffer.length)
      res.end(finalBuffer)
    } catch (err) {
      if (!res.headersSent)
        res.status(500).json({ success: false, message: 'Gagal menerapkan kop surat PDF' })
      else
        res.end()
    }
  })
}

module.exports = {
  pipeWithLetterhead,
  applyLetterheadToBuffer,
}
