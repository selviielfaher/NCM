const express = require('express')
const itemController = require('./item.controller')
const ctrl = require('./inventory.controller')
const { createItemSchema, updateItemSchema } = require('./item.validation')
const {
  idParamSchema,
  createWarehouseSchema,
  updateWarehouseSchema,
  createSupplierSchema,
  updateSupplierSchema,
  createPoSchema,
  updatePoSchema,
  approvalNoteSchema,
  rejectNoteSchema,
  grnSchema,
  stockOutSchema,
  returnProjectSchema,
  adjustmentSchema,
  transferSchema,
  replaceSerialSchema,
  labelsBatchSchema,
  signedDoSchema,
} = require('./inventory.validation')
const validate = require('../../middlewares/validate.middleware')
const { verifyToken } = require('../../middlewares/auth.middleware')
const { requirePermission } = require('../../middlewares/rbac.middleware')

const router = express.Router()

router.use(verifyToken)

// Items (Catalog)
router.get('/items', requirePermission('inventory:item:read'), itemController.list)
router.get('/items/:id', requirePermission('inventory:item:read'), validate(idParamSchema, 'params'), itemController.getById)
router.post('/items', requirePermission('inventory:item:create'), validate(createItemSchema), itemController.create)
router.put('/items/:id', requirePermission('inventory:item:update'), validate(idParamSchema, 'params'), validate(updateItemSchema), itemController.update)
router.delete('/items/:id', requirePermission('inventory:item:delete'), validate(idParamSchema, 'params'), itemController.remove)

// Warehouses & Stock Balances
router.get('/warehouses', requirePermission('inventory:warehouse:read'), ctrl.listWarehouses)
router.post('/warehouses', requirePermission('inventory:warehouse:create'), validate(createWarehouseSchema), ctrl.createWarehouse)
router.put('/warehouses/:id', requirePermission('inventory:warehouse:update'), validate(idParamSchema, 'params'), validate(updateWarehouseSchema), ctrl.updateWarehouse)
router.get('/stock-balances', requirePermission('inventory:item:read'), ctrl.listStockBalances)

// Suppliers
router.get('/suppliers', requirePermission('inventory:supplier:read'), ctrl.listSuppliers)
router.post('/suppliers', requirePermission('inventory:supplier:create'), validate(createSupplierSchema), ctrl.createSupplier)
router.put('/suppliers/:id', requirePermission('inventory:supplier:update'), validate(idParamSchema, 'params'), validate(updateSupplierSchema), ctrl.updateSupplier)

// Purchase Orders
router.get('/purchase-orders', requirePermission('inventory:po:read'), ctrl.listPurchaseOrders)
router.get('/purchase-orders/:id', requirePermission('inventory:po:read'), validate(idParamSchema, 'params'), ctrl.getPurchaseOrderById)
router.post('/purchase-orders', requirePermission('inventory:po:create'), validate(createPoSchema), ctrl.createPurchaseOrder)
router.put('/purchase-orders/:id', requirePermission('inventory:po:update'), validate(idParamSchema, 'params'), validate(updatePoSchema), ctrl.updatePurchaseOrder)
router.post('/purchase-orders/:id/submit', requirePermission('inventory:po:update'), validate(idParamSchema, 'params'), ctrl.submitPurchaseOrder)
router.post('/purchase-orders/:id/approve', requirePermission('inventory:po:approve'), validate(idParamSchema, 'params'), validate(approvalNoteSchema), ctrl.approvePurchaseOrder)
router.post('/purchase-orders/:id/reject', requirePermission('inventory:po:approve'), validate(idParamSchema, 'params'), validate(rejectNoteSchema), ctrl.rejectPurchaseOrder)
router.get('/purchase-orders/:id/pdf', requirePermission('inventory:po:export'), validate(idParamSchema, 'params'), ctrl.exportPurchaseOrderPdf)

// Stock Movements
router.get('/movements', requirePermission('inventory:movement:read'), ctrl.listMovements)
router.post('/movements/grn', requirePermission('inventory:movement:create'), validate(grnSchema), ctrl.processGrn)
router.post('/movements/stock-out', requirePermission('inventory:movement:create'), validate(stockOutSchema), ctrl.processStockOut)
router.post('/movements/return', requirePermission('inventory:movement:create'), validate(returnProjectSchema), ctrl.processReturn)
router.post('/movements/adjustment', requirePermission('inventory:movement:adjust'), validate(adjustmentSchema), ctrl.processAdjustment)
router.post('/movements/transfer', requirePermission('inventory:movement:create'), validate(transferSchema), ctrl.processTransfer)
router.patch('/movements/:id/signed-do', requirePermission('inventory:movement:create'), validate(idParamSchema, 'params'), validate(signedDoSchema), ctrl.uploadSignedDeliveryOrder)

// Serials, RMA & QR Labels
router.get('/serials', requirePermission('inventory:serial:read'), ctrl.listSerials)
router.post('/serials/labels-batch-pdf', requirePermission('inventory:serial:export'), validate(labelsBatchSchema), ctrl.exportBatchLabelsPdf)
router.get('/serials/:serialNumber/history', requirePermission('inventory:serial:read'), ctrl.getSerialHistory)
router.get('/serials/:serialNumber/label-pdf', requirePermission('inventory:serial:export'), ctrl.exportSingleLabelPdf)
router.post('/serials/:id/replace', requirePermission('inventory:rma:create'), validate(idParamSchema, 'params'), validate(replaceSerialSchema), ctrl.replaceSerial)

module.exports = router
