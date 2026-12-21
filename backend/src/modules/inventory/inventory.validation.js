const Joi = require('joi')

const objectId = Joi.string().pattern(/^[0-9a-fA-F]{24}$/).messages({
  'string.pattern.base': 'Format ID tidak valid',
})

const idParamSchema = Joi.object({ id: objectId.required() })

// ---- Warehouse ----
const createWarehouseSchema = Joi.object({
  code: Joi.string().trim().uppercase().min(2).max(30).required(),
  name: Joi.string().trim().min(2).max(150).required(),
  address: Joi.string().trim().max(500).allow('', null).default(''),
  picUserId: objectId.allow(null, '').optional(),
  isPrimary: Joi.boolean().default(false),
})

const updateWarehouseSchema = Joi.object({
  code: Joi.string().trim().uppercase().min(2).max(30).optional(),
  name: Joi.string().trim().min(2).max(150).optional(),
  address: Joi.string().trim().max(500).allow('', null).optional(),
  picUserId: objectId.allow(null, '').optional(),
  isPrimary: Joi.boolean().optional(),
})

// ---- Supplier ----
const createSupplierSchema = Joi.object({
  name: Joi.string().trim().min(2).max(200).required(),
  contactPerson: Joi.string().trim().max(120).allow('', null).default(''),
  phone: Joi.string().trim().max(30).allow('', null).default(''),
  email: Joi.string().email().trim().lowercase().allow('', null).default(''),
  address: Joi.string().trim().max(500).allow('', null).default(''),
  npwp: Joi.string().trim().max(40).allow('', null).default(''),
  paymentTermsDays: Joi.number().min(0).default(30),
})

const updateSupplierSchema = Joi.object({
  name: Joi.string().trim().min(2).max(200).optional(),
  contactPerson: Joi.string().trim().max(120).allow('', null).optional(),
  phone: Joi.string().trim().max(30).allow('', null).optional(),
  email: Joi.string().email().trim().lowercase().allow('', null).optional(),
  address: Joi.string().trim().max(500).allow('', null).optional(),
  npwp: Joi.string().trim().max(40).allow('', null).optional(),
  paymentTermsDays: Joi.number().min(0).optional(),
})

// ---- Purchase Order ----
const poItemSchema = Joi.object({
  itemId: objectId.required(),
  qtyOrdered: Joi.number().min(1).required(),
  unitCost: Joi.number().min(0).required(),
})

const createPoSchema = Joi.object({
  supplierId: objectId.required(),
  warehouseId: objectId.required(),
  orderDate: Joi.date().iso().optional(),
  expectedDate: Joi.date().iso().allow(null, '').optional(),
  items: Joi.array().items(poItemSchema).min(1).required(),
  taxPercent: Joi.number().min(0).max(100).default(11),
  notes: Joi.string().trim().max(2000).allow('', null).default(''),
})

const updatePoSchema = Joi.object({
  supplierId: objectId.optional(),
  warehouseId: objectId.optional(),
  orderDate: Joi.date().iso().optional(),
  expectedDate: Joi.date().iso().allow(null, '').optional(),
  items: Joi.array().items(poItemSchema).min(1).optional(),
  taxPercent: Joi.number().min(0).max(100).optional(),
  notes: Joi.string().trim().max(2000).allow('', null).optional(),
})

const approvalNoteSchema = Joi.object({
  note: Joi.string().trim().max(1000).allow('', null).default(''),
})

const rejectNoteSchema = Joi.object({
  note: Joi.string().trim().min(3).max(1000).required(),
})

// ---- Stock Movements ----
const grnSchema = Joi.object({
  purchaseOrderId: objectId.required(),
  warehouseId: objectId.optional(),
  movementDate: Joi.date().iso().optional(),
  supplierInvoiceNumber: Joi.string().trim().max(120).allow('', null).default(''),
  notes: Joi.string().trim().max(1000).allow('', null).default(''),
  items: Joi.array().items(Joi.object({
    itemId: objectId.required(),
    qty: Joi.number().min(0).required(),
    defectiveQty: Joi.number().min(0).default(0),
    serialNumbers: Joi.array().items(Joi.string().trim().uppercase()).default([]),
    defectiveSerialNumbers: Joi.array().items(Joi.string().trim().uppercase()).default([]),
  })).min(1).required(),
})

const stockOutSchema = Joi.object({
  warehouseId: objectId.required(),
  outMode: Joi.string().valid('project', 'non_project').default('project'),
  projectId: Joi.when('outMode', {
    is: 'project',
    then: objectId.required(),
    otherwise: objectId.allow(null, '').optional(),
  }),
  outPurpose: Joi.when('outMode', {
    is: 'non_project',
    then: Joi.string().valid('internal', 'sample_demo', 'warranty_replacement', 'direct_sale', 'other').required().messages({
      'any.required': 'Keperluan pengeluaran non-proyek wajib dipilih',
    }),
    otherwise: Joi.string().allow(null, '').optional(),
  }),
  recipientName: Joi.string().trim().max(200).allow('', null).default(''),
  movementDate: Joi.date().iso().optional(),
  notes: Joi.when('outMode', {
    is: 'non_project',
    then: Joi.string().trim().min(3).max(1000).required().messages({
      'any.required': 'Catatan / keterangan pengeluaran non-proyek wajib diisi',
      'string.min': 'Catatan pengeluaran non-proyek minimal 3 karakter',
    }),
    otherwise: Joi.string().trim().max(1000).allow('', null).default(''),
  }),
  items: Joi.array().items(Joi.object({
    itemId: objectId.required(),
    boqId: objectId.allow(null, '').optional(),
    qty: Joi.number().min(1).required(),
    serialNumbers: Joi.array().items(Joi.string().trim().uppercase()).default([]),
  })).min(1).required(),
})

const returnProjectSchema = Joi.object({
  warehouseId: objectId.required(),
  projectId: objectId.required(),
  condition: Joi.string().valid('good', 'defective').required(),
  movementDate: Joi.date().iso().optional(),
  notes: Joi.string().trim().max(1000).allow('', null).default(''),
  items: Joi.array().items(Joi.object({
    itemId: objectId.required(),
    boqId: objectId.allow(null, '').optional(),
    qty: Joi.number().min(1).required(),
    serialNumbers: Joi.array().items(Joi.string().trim().uppercase()).default([]),
  })).min(1).required(),
})

const adjustmentSchema = Joi.object({
  warehouseId: objectId.required(),
  movementDate: Joi.date().iso().optional(),
  notes: Joi.string().trim().min(3).max(1000).required().messages({
    'any.required': 'Alasan penyesuaian stok (notes) wajib diisi',
  }),
  items: Joi.array().items(Joi.object({
    itemId: objectId.required(),
    qty: Joi.number().invalid(0).required(),
    unitCost: Joi.number().min(0).optional(),
    serialNumbers: Joi.array().items(Joi.string().trim().uppercase()).default([]),
  })).min(1).required(),
})

const transferSchema = Joi.object({
  warehouseId: objectId.required(),
  toWarehouseId: objectId.required(),
  movementDate: Joi.date().iso().optional(),
  notes: Joi.string().trim().max(1000).allow('', null).default(''),
  items: Joi.array().items(Joi.object({
    itemId: objectId.required(),
    qty: Joi.number().min(0).required(),
    defectiveQty: Joi.number().min(0).default(0),
    serialNumbers: Joi.array().items(Joi.string().trim().uppercase()).default([]),
    defectiveSerialNumbers: Joi.array().items(Joi.string().trim().uppercase()).default([]),
  })).min(1).required(),
})

// ---- Serial / RMA & Labels ----
const replaceSerialSchema = Joi.object({
  replacementSerialNumber: Joi.string().trim().uppercase().required(),
  notes: Joi.string().trim().max(1000).allow('', null).default(''),
})

const labelsBatchSchema = Joi.object({
  serialNumbers: Joi.array().items(Joi.string().trim().uppercase()).min(1).max(200).required(),
  format: Joi.string().valid('a4_grid', 'thermal_50x30').default('a4_grid'),
})

const signedDoSchema = Joi.object({
  signedDeliveryOrderUrl: Joi.string().trim().min(3).max(500).required(),
  receivedBy: Joi.string().trim().max(150).allow('', null).default(''),
  deliveredAt: Joi.date().iso().optional(),
})

module.exports = {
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
}
