/**
 * Mengekstrak Serial Number bersih dari hasil scan QR URL atau Barcode 1D.
 * Contoh:
 * - "http://localhost:5175/inventory/serials/SN-001" -> "SN-001"
 * - "/inventory/serials/SN%20001?foo=1" -> "SN 001"
 * - "sn-001" -> "SN-001"
 */
export const extractSerialNumber = raw => {
  const trimmed = String(raw || '').trim()
  if (!trimmed)
    return ''

  const match = trimmed.match(/\/inventory\/serials\/([^/?#]+)/i)
  if (match && match[1]) {
    try {
      return decodeURIComponent(match[1]).trim().toUpperCase()
    } catch {
      return match[1].trim().toUpperCase()
    }
  }

  return trimmed.toUpperCase()
}

export const parseMultipleSerials = raw => {
  return String(raw || '')
    .split(/[\n,;\t]+/)
    .map(part => extractSerialNumber(part))
    .filter(Boolean)
}
