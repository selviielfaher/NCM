const asyncHandler = require('../../utils/asyncHandler')
const { sendSuccess } = require('../../utils/apiResponse')
const warehouseService = require('./warehouse.service')
const supplierService = require('./supplier.service')
const poService = require('./purchaseOrder.service')
const movementService = require('./stockMovement.service')
const serialService = require('./serial.service')
const { streamPurchaseOrderPdf, streamSerialLabelsPdf } = require('./inventoryPdf.service')

const ctx = req => ({
  ipAddress: req.ip || req.connection?.remoteAddress || '',
  userAgent: req.headers['user-agent'] || '',
})

// ---- Warehouses & Stock Balances ----
const listWarehouses = asyncHandler(async (req, res) => {
  const data = await warehouseService.listWarehouses()
  return sendSuccess(res, { message: 'Daftar gudang berhasil diambil', data })
})

const createWarehouse = asyncHandler(async (req, res) => {
  const data = await warehouseService.createWarehouse(req.body, req.user, ctx(req))
  return sendSuccess(res, { statusCode: 201, message: 'Gudang baru berhasil ditambahkan', data })
})

const updateWarehouse = asyncHandler(async (req, res) => {
  const data = await warehouseService.updateWarehouse(req.params.id, req.body, req.user, ctx(req))
  return sendSuccess(res, { message: 'Gudang berhasil diperbarui', data })
})

const listStockBalances = asyncHandler(async (req, res) => {
  const data = await warehouseService.listStockBalances(req.query, req.user)
  return sendSuccess(res, { message: 'Saldo stok berhasil diambil', data })
})

// ---- Suppliers ----
const listSuppliers = asyncHandler(async (req, res) => {
  const { items, meta } = await supplierService.listSuppliers(req.query)
  return sendSuccess(res, { message: 'Daftar supplier berhasil diambil', data: items, meta })
})

const createSupplier = asyncHandler(async (req, res) => {
  const data = await supplierService.createSupplier(req.body, req.user, ctx(req))
  return sendSuccess(res, { statusCode: 201, message: 'Supplier baru berhasil ditambahkan', data })
})

const updateSupplier = asyncHandler(async (req, res) => {
  const data = await supplierService.updateSupplier(req.params.id, req.body, req.user, ctx(req))
  return sendSuccess(res, { message: 'Supplier berhasil diperbarui', data })
})

// ---- Purchase Orders ----
const listPurchaseOrders = asyncHandler(async (req, res) => {
  const { items, meta } = await poService.listPurchaseOrders(req.query, req.user)
  return sendSuccess(res, { message: 'Daftar Purchase Order berhasil diambil', data: items, meta })
})

const getPurchaseOrderById = asyncHandler(async (req, res) => {
  const data = await poService.getPurchaseOrderById(req.params.id, req.user)
  return sendSuccess(res, { message: 'Detail Purchase Order berhasil diambil', data })
})

const createPurchaseOrder = asyncHandler(async (req, res) => {
  const data = await poService.createPurchaseOrder(req.body, req.user, ctx(req))
  return sendSuccess(res, { statusCode: 201, message: 'Draft Purchase Order berhasil dibuat', data })
})

const updatePurchaseOrder = asyncHandler(async (req, res) => {
  const data = await poService.updatePurchaseOrder(req.params.id, req.body, req.user, ctx(req))
  return sendSuccess(res, { message: 'Purchase Order berhasil diperbarui', data })
})

const submitPurchaseOrder = asyncHandler(async (req, res) => {
  const data = await poService.submitPurchaseOrder(req.params.id, req.user, ctx(req))
  return sendSuccess(res, { message: 'Purchase Order diajukan ke Director', data })
})

const approvePurchaseOrder = asyncHandler(async (req, res) => {
  const data = await poService.approvePurchaseOrder(req.params.id, req.body || {}, req.user, ctx(req))
  return sendSuccess(res, { message: 'Purchase Order disetujui', data })
})

const rejectPurchaseOrder = asyncHandler(async (req, res) => {
  const data = await poService.rejectPurchaseOrder(req.params.id, req.body, req.user, ctx(req))
  return sendSuccess(res, { message: 'Purchase Order ditolak', data })
})

const exportPurchaseOrderPdf = asyncHandler(async (req, res) => {
  const po = await poService.getPurchaseOrderForPdf(req.params.id, req.user)
  return streamPurchaseOrderPdf(res, po)
})

// ---- Stock Movements ----
const listMovements = asyncHandler(async (req, res) => {
  const { items, meta } = await movementService.listMovements(req.query, req.user)
  return sendSuccess(res, { message: 'Riwayat pergerakan stok berhasil diambil', data: items, meta })
})

const processGrn = asyncHandler(async (req, res) => {
  const data = await movementService.processGrn(req.body, req.user, ctx(req))
  return sendSuccess(res, { statusCode: 201, message: 'Penerimaan barang (GRN) berhasil diproses', data })
})

const processStockOut = asyncHandler(async (req, res) => {
  const data = await movementService.processStockOut(req.body, req.user, ctx(req))
  return sendSuccess(res, { statusCode: 201, message: 'Pengeluaran barang ke proyek (DO) berhasil diproses', data })
})

const processReturn = asyncHandler(async (req, res) => {
  const data = await movementService.processReturn(req.body, req.user, ctx(req))
  return sendSuccess(res, { statusCode: 201, message: 'Retur barang dari proyek berhasil diproses', data })
})

const processAdjustment = asyncHandler(async (req, res) => {
  const data = await movementService.processAdjustment(req.body, req.user, ctx(req))
  return sendSuccess(res, { statusCode: 201, message: 'Penyesuaian stok berhasil diproses', data })
})

const processTransfer = asyncHandler(async (req, res) => {
  const data = await movementService.processTransfer(req.body, req.user, ctx(req))
  return sendSuccess(res, { statusCode: 201, message: 'Transfer stok antar gudang berhasil diproses', data })
})

const uploadSignedDeliveryOrder = asyncHandler(async (req, res) => {
  const data = await movementService.uploadSignedDeliveryOrder(req.params.id, req.body, req.user, ctx(req))
  return sendSuccess(res, { message: 'Surat Jalan / Delivery Order bertanda tangan berhasil diunggah', data })
})

// ---- Serials, RMA & QR Labels ----
const listSerials = asyncHandler(async (req, res) => {
  const { items, meta } = await serialService.listSerials(req.query)
  return sendSuccess(res, { message: 'Daftar Serial Number berhasil diambil', data: items, meta })
})

const getSerialHistory = asyncHandler(async (req, res) => {
  const data = await serialService.getSerialHistory(req.params.serialNumber)
  return sendSuccess(res, { message: 'Riwayat lengkap unit berhasil diambil', data })
})

const replaceSerial = asyncHandler(async (req, res) => {
  const data = await serialService.replaceSerial(req.params.id, req.body, req.user, ctx(req))
  return sendSuccess(res, { message: 'Penggantian unit (RMA) berhasil diproses', data })
})

const exportSingleLabelPdf = asyncHandler(async (req, res) => {
  const format = req.query.format === 'thermal_50x30' ? 'thermal_50x30' : 'a4_grid'
  const docs = await serialService.getSerialsForLabels([req.params.serialNumber])
  const safeName = `label-${docs[0].serialNumber.replace(/[^A-Z0-9_-]/gi, '-')}.pdf`
  return streamSerialLabelsPdf(res, docs, format, safeName)
})

const exportBatchLabelsPdf = asyncHandler(async (req, res) => {
  const { serialNumbers, format } = req.body
  const docs = await serialService.getSerialsForLabels(serialNumbers)
  return streamSerialLabelsPdf(res, docs, format, `labels-batch-${Date.now()}.pdf`)
})

module.exports = {
  listWarehouses,
  createWarehouse,
  updateWarehouse,
  listStockBalances,
  listSuppliers,
  createSupplier,
  updateSupplier,
  listPurchaseOrders,
  getPurchaseOrderById,
  createPurchaseOrder,
  updatePurchaseOrder,
  submitPurchaseOrder,
  approvePurchaseOrder,
  rejectPurchaseOrder,
  exportPurchaseOrderPdf,
  listMovements,
  processGrn,
  processStockOut,
  processReturn,
  processAdjustment,
  processTransfer,
  uploadSignedDeliveryOrder,
  listSerials,
  getSerialHistory,
  replaceSerial,
  exportSingleLabelPdf,
  exportBatchLabelsPdf,
}
