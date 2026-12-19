const Joi = require('joi')

const objectId = Joi.string().pattern(/^[0-9a-fA-F]{24}$/).messages({
  'string.pattern.base': 'Format ID tidak valid',
})

const idParamSchema = Joi.object({ id: objectId.required() })
const projectIdParamSchema = Joi.object({ projectId: objectId.required() })

// ---- COA ----
const createCoaSchema = Joi.object({
  code: Joi.string().trim().min(2).max(20).required(),
  name: Joi.string().trim().min(2).max(150).required(),
  accountType: Joi.string().valid('asset', 'liability', 'equity', 'revenue', 'expense').required(),
  normalBalance: Joi.string().valid('debit', 'credit').required(),
  parentId: objectId.allow(null, '').optional(),
  isActive: Joi.boolean().default(true),
})

const updateCoaSchema = Joi.object({
  name: Joi.string().trim().min(2).max(150).optional(),
  parentId: objectId.allow(null, '').optional(),
  isActive: Joi.boolean().optional(),
})

// ---- Journal ----
const createJournalSchema = Joi.object({
  entryDate: Joi.date().iso().optional(),
  projectId: objectId.allow(null, '').optional(),
  description: Joi.string().trim().min(3).max(500).required(),
  lines: Joi.array().items(Joi.object({
    accountId: objectId.required(),
    debit: Joi.number().min(0).default(0),
    credit: Joi.number().min(0).default(0),
    memo: Joi.string().trim().max(300).allow('', null).default(''),
  })).min(2).required(),
})

// ---- Invoice ----
const invoiceItemSchema = Joi.object({
  description: Joi.string().trim().min(1).max(300).required(),
  qty: Joi.number().min(1).required(),
  unitPrice: Joi.number().min(0).required(),
})

const createInvoiceSchema = Joi.object({
  clientId: objectId.required(),
  projectId: objectId.allow(null, '').optional(),
  milestoneId: objectId.allow(null, '').optional(),
  issueDate: Joi.date().iso().optional(),
  dueDate: Joi.date().iso().required(),
  items: Joi.array().items(invoiceItemSchema).min(1).required(),
  discountAmount: Joi.number().min(0).default(0),
  taxPercent: Joi.number().min(0).max(100).default(11),
  pph23Percent: Joi.number().min(0).max(100).default(0),
  notes: Joi.string().trim().max(2000).allow('', null).default(''),
})

const updateInvoiceSchema = Joi.object({
  dueDate: Joi.date().iso().optional(),
  items: Joi.array().items(invoiceItemSchema).min(1).optional(),
  discountAmount: Joi.number().min(0).optional(),
  taxPercent: Joi.number().min(0).max(100).optional(),
  pph23Percent: Joi.number().min(0).max(100).optional(),
  status: Joi.string().valid('draft', 'sent', 'void').optional(),
  notes: Joi.string().trim().max(2000).allow('', null).optional(),
})

// ---- Payment ----
const createPaymentSchema = Joi.object({
  paymentDirection: Joi.string().valid('in_ar', 'out_ap').required(),
  invoiceId: objectId.allow(null, '').optional(),
  vendorBillId: objectId.allow(null, '').optional(),
  paymentDate: Joi.date().iso().optional(),
  amount: Joi.number().min(1).required(),
  method: Joi.string().valid('bank_transfer', 'cash', 'check', 'other').default('bank_transfer'),
  bankAccountId: objectId.required(),
  referenceNo: Joi.string().trim().max(120).allow('', null).default(''),
  proofUrl: Joi.string().trim().max(500).allow('', null).default(null),
  notes: Joi.string().trim().max(1000).allow('', null).default(''),
})

// ---- Vendor Bill ----
const billItemSchema = Joi.object({
  description: Joi.string().trim().min(1).max(300).required(),
  qty: Joi.number().min(1).required(),
  unitCost: Joi.number().min(0).required(),
})

const createVendorBillSchema = Joi.object({
  billType: Joi.string().valid('po_goods', 'subcon_service', 'general_vendor').required(),
  supplierId: objectId.required(),
  projectId: objectId.allow(null, '').optional(),
  purchaseOrderId: objectId.allow(null, '').optional(),
  supplierInvoiceNumber: Joi.string().trim().max(120).allow('', null).default(''),
  subconSpkNumber: Joi.string().trim().max(120).allow('', null).default(''),
  billDate: Joi.date().iso().optional(),
  dueDate: Joi.date().iso().required(),
  items: Joi.array().items(billItemSchema).min(1).required(),
  taxPercent: Joi.number().min(0).max(100).default(0),
  pph23Percent: Joi.number().min(0).max(100).default(0),
  attachmentUrl: Joi.string().trim().max(500).allow('', null).default(null),
  notes: Joi.string().trim().max(2000).allow('', null).default(''),
})

const updateVendorBillSchema = Joi.object({
  dueDate: Joi.date().iso().optional(),
  supplierInvoiceNumber: Joi.string().trim().max(120).allow('', null).optional(),
  subconSpkNumber: Joi.string().trim().max(120).allow('', null).optional(),
  items: Joi.array().items(billItemSchema).min(1).optional(),
  taxPercent: Joi.number().min(0).max(100).optional(),
  pph23Percent: Joi.number().min(0).max(100).optional(),
  status: Joi.string().valid('draft', 'approved', 'void').optional(),
  attachmentUrl: Joi.string().trim().max(500).allow('', null).optional(),
  notes: Joi.string().trim().max(2000).allow('', null).optional(),
})

// ---- Cash Advance ----
const createCashAdvanceSchema = Joi.object({
  projectId: objectId.required(),
  purpose: Joi.string().trim().min(3).max(500).required(),
  requestedAmount: Joi.number().min(1).required(),
})

const approveCashAdvanceSchema = Joi.object({
  approvedAmount: Joi.number().min(1).optional(),
  note: Joi.string().trim().max(500).allow('', null).default(''),
})

const rejectNoteSchema = Joi.object({
  note: Joi.string().trim().min(3).max(500).required(),
})

const disburseCashAdvanceSchema = Joi.object({
  bankAccountId: objectId.required(),
  note: Joi.string().trim().max(500).allow('', null).default(''),
})

const settleCashAdvanceSchema = Joi.object({
  returnedAmount: Joi.number().min(0).default(0),
  bankAccountId: objectId.allow(null, '').optional(),
  settlementItems: Joi.array().items(Joi.object({
    category: Joi.string().trim().required(),
    description: Joi.string().trim().required(),
    amount: Joi.number().min(0).required(),
    receiptUrl: Joi.string().trim().allow('', null).default(null),
  })).default([]),
})

// ---- Expense ----
const createExpenseSchema = Joi.object({
  projectId: objectId.allow(null, '').optional(),
  expenseAccountId: objectId.required(),
  category: Joi.string().trim().max(80).default('operational'),
  expenseDate: Joi.date().iso().optional(),
  amount: Joi.number().min(1).required(),
  description: Joi.string().trim().min(3).max(500).required(),
  receiptUrl: Joi.string().trim().max(500).allow('', null).default(null),
})

const updateExpenseSchema = Joi.object({
  status: Joi.string().valid('pending_pm', 'pending_finance', 'pending_director', 'approved', 'paid', 'rejected').optional(),
  description: Joi.string().trim().min(3).max(500).optional(),
  receiptUrl: Joi.string().trim().max(500).allow('', null).optional(),
})

// ---- Commission ----
const updateCommissionConfigSchema = Joi.object({
  roleType: Joi.string().valid('sales', 'director').required(),
  ratePercent: Joi.number().min(0).max(100).required(),
  minMarginPercent: Joi.number().min(0).max(100).default(0),
  isActive: Joi.boolean().default(true),
  notes: Joi.string().trim().max(500).allow('', null).default(''),
})

const calculateCommissionSchema = Joi.object({
  salesRecipientId: objectId.allow(null, '').optional(),
  directorRecipientId: objectId.allow(null, '').optional(),
})

const payCommissionSchema = Joi.object({
  bankAccountId: objectId.required(),
  notes: Joi.string().trim().max(500).allow('', null).default(''),
})

// ---- Operational Budgets & Petty Cash ----
const BUDGET_CATEGORIES = ['payroll', 'petty_cash', 'utilities', 'internet_telecom', 'office_supplies', 'rent_maintenance', 'transport', 'other']

const upsertBudgetSchema = Joi.object({
  period: Joi.string().pattern(/^\d{4}-\d{2}$/).required().messages({
    'string.pattern.base': 'Format periode harus YYYY-MM',
  }),
  category: Joi.string().valid(...BUDGET_CATEGORIES).required(),
  accountId: objectId.allow(null, '').optional(),
  budgetAmount: Joi.number().min(0).required(),
  notes: Joi.string().trim().max(500).allow('', null).default(''),
})

const upsertAnnualBudgetSchema = Joi.object({
  year: Joi.string().pattern(/^\d{4}$/).required().messages({
    'string.pattern.base': 'Format tahun harus 4 digit (contoh: 2027)',
  }),
  category: Joi.string().valid(...BUDGET_CATEGORIES).required(),
  accountId: objectId.allow(null, '').optional(),
  annualAmount: Joi.number().min(0).required(),
  notes: Joi.string().trim().max(500).allow('', null).default(''),
})

const pettyCashTopupSchema = Joi.object({
  txDate: Joi.date().iso().optional(),
  amount: Joi.number().min(1).required(),
  description: Joi.string().trim().min(2).max(500).default('Top-Up Kas Kecil (Petty Cash)'),
  receiptUrl: Joi.string().trim().max(500).allow('', null).default(null),
})

const pettyCashExpenseSchema = Joi.object({
  txDate: Joi.date().iso().optional(),
  category: Joi.string().valid('utilities', 'internet_telecom', 'office_supplies', 'rent_maintenance', 'transport', 'other').default('other'),
  accountId: objectId.allow(null, '').optional(),
  amount: Joi.number().min(1).required(),
  description: Joi.string().trim().min(3).max(500).required(),
  receiptUrl: Joi.string().trim().max(500).allow('', null).default(null),
})

// ---- Shareholders & Dividends ----
const createShareholderSchema = Joi.object({
  name: Joi.string().trim().min(2).max(150).required(),
  email: Joi.string().email().trim().lowercase().allow('', null).default(''),
  phone: Joi.string().trim().max(30).allow('', null).default(''),
  identityNumber: Joi.string().trim().max(40).allow('', null).default(''),
  ownershipPercent: Joi.number().min(0).max(100).required(),
  paidInCapital: Joi.number().min(0).default(0),
  joinDate: Joi.date().iso().optional(),
  notes: Joi.string().trim().max(500).allow('', null).default(''),
  recordCapitalJournal: Joi.boolean().default(false),
})

const updateShareholderSchema = createShareholderSchema.fork(['name', 'ownershipPercent'], f => f.optional()).keys({
  isActive: Joi.boolean().optional(),
})

const distributeDividendSchema = Joi.object({
  period: Joi.string().trim().min(2).max(40).required(),
  distributionDate: Joi.date().iso().optional(),
  totalAmount: Joi.number().min(1).required(),
  bankAccountId: objectId.allow(null, '').optional(),
  notes: Joi.string().trim().max(500).allow('', null).default(''),
})

module.exports = {
  idParamSchema,
  projectIdParamSchema,
  createCoaSchema,
  updateCoaSchema,
  createJournalSchema,
  createInvoiceSchema,
  updateInvoiceSchema,
  createPaymentSchema,
  createVendorBillSchema,
  updateVendorBillSchema,
  createCashAdvanceSchema,
  approveCashAdvanceSchema,
  rejectNoteSchema,
  disburseCashAdvanceSchema,
  settleCashAdvanceSchema,
  createExpenseSchema,
  updateExpenseSchema,
  updateCommissionConfigSchema,
  calculateCommissionSchema,
  payCommissionSchema,
  upsertBudgetSchema,
  upsertAnnualBudgetSchema,
  pettyCashTopupSchema,
  pettyCashExpenseSchema,
  createShareholderSchema,
  updateShareholderSchema,
  distributeDividendSchema,
}
