const Joi = require('joi')

const objectId = Joi.string().pattern(/^[0-9a-fA-F]{24}$/).messages({
  'string.pattern.base': 'Format ID tidak valid',
})

const idParamSchema = Joi.object({ id: objectId.required() })
const projectIdParamSchema = Joi.object({ projectId: objectId.required() })
const projectNestedParamSchema = Joi.object({
  projectId: objectId.required(),
  id: objectId.required(),
})

const costBudgetSchema = Joi.object({
  material: Joi.number().min(0).default(0),
  subcon: Joi.number().min(0).default(0),
  cashAdvance: Joi.number().min(0).default(0),
  expense: Joi.number().min(0).default(0),
  notes: Joi.string().trim().max(1000).allow('', null).default(''),
})

// ---- Project ----
const createProjectSchema = Joi.object({
  name: Joi.string().trim().min(2).max(200).required(),
  projectType: Joi.string().valid('installation', 'maintenance', 'upgrade', 'internal').default('installation'),
  clientId: objectId.optional(),
  leadId: objectId.allow(null, '').optional(),
  quotationId: objectId.allow(null, '').optional(),
  copyBoqFromQuotation: Joi.boolean().default(true),
  clientPoNumber: Joi.string().trim().max(120).allow('', null).default(''),
  clientPoUrl: Joi.string().trim().max(500).allow('', null).default(null),
  siteAddress: Joi.string().trim().max(500).allow('', null).default(''),
  contractValue: Joi.number().min(0).optional(),
  costBudget: costBudgetSchema.optional(),
  status: Joi.string().valid('planning', 'in_progress', 'on_hold', 'completed', 'cancelled').default('planning'),
  startDate: Joi.date().iso().allow(null, '').optional(),
  targetEndDate: Joi.date().iso().allow(null, '').optional(),
  pmId: objectId.optional(),
  teamMemberIds: Joi.array().items(objectId).default([]),
  notes: Joi.string().trim().max(3000).allow('', null).default(''),
})

const updateProjectSchema = Joi.object({
  name: Joi.string().trim().min(2).max(200).optional(),
  projectType: Joi.string().valid('installation', 'maintenance', 'upgrade', 'internal').optional(),
  clientId: objectId.optional(),
  clientPoNumber: Joi.string().trim().max(120).allow('', null).optional(),
  clientPoUrl: Joi.string().trim().max(500).allow('', null).optional(),
  siteAddress: Joi.string().trim().max(500).allow('', null).optional(),
  contractValue: Joi.number().min(0).optional(),
  costBudget: costBudgetSchema.optional(),
  status: Joi.string().valid('planning', 'in_progress', 'on_hold', 'completed', 'cancelled').optional(),
  startDate: Joi.date().iso().allow(null, '').optional(),
  targetEndDate: Joi.date().iso().allow(null, '').optional(),
  pmId: objectId.optional(),
  teamMemberIds: Joi.array().items(objectId).optional(),
  notes: Joi.string().trim().max(3000).allow('', null).optional(),
})

const updatePublicShareSchema = Joi.object({
  isEnabled: Joi.boolean().optional(),
  regenerateToken: Joi.boolean().default(false),
  expiresAt: Joi.date().iso().allow(null, '').optional(),
})

// ---- BoQ ----
const createBoqSchema = Joi.object({
  itemType: Joi.string().valid('product', 'consumable', 'service').default('product'),
  itemId: objectId.allow(null, '').optional(),
  itemName: Joi.string().trim().min(2).max(200).required(),
  specification: Joi.string().trim().max(500).allow('', null).default(''),
  unit: Joi.string().trim().max(30).default('unit'),
  plannedQty: Joi.number().min(1).required(),
  notes: Joi.string().trim().max(500).allow('', null).default(''),
})

const updateBoqSchema = Joi.object({
  itemType: Joi.string().valid('product', 'consumable', 'service').optional(),
  itemId: objectId.allow(null, '').optional(),
  itemName: Joi.string().trim().min(2).max(200).optional(),
  specification: Joi.string().trim().max(500).allow('', null).optional(),
  unit: Joi.string().trim().max(30).optional(),
  plannedQty: Joi.number().min(1).optional(),
  notes: Joi.string().trim().max(500).allow('', null).optional(),
})

// ---- Milestone ----
const createMilestoneSchema = Joi.object({
  title: Joi.string().trim().min(2).max(200).required(),
  description: Joi.string().trim().max(1000).allow('', null).default(''),
  dueDate: Joi.date().iso().allow(null, '').optional(),
  weightPercent: Joi.number().min(0).max(100).default(0),
  isBillable: Joi.boolean().default(false),
  billingPercent: Joi.number().min(0).max(100).default(0),
  billingAmount: Joi.number().min(0).default(0),
  status: Joi.string().valid('pending', 'in_progress', 'completed').default('pending'),
  sortOrder: Joi.number().default(0),
})

const updateMilestoneSchema = Joi.object({
  title: Joi.string().trim().min(2).max(200).optional(),
  description: Joi.string().trim().max(1000).allow('', null).optional(),
  dueDate: Joi.date().iso().allow(null, '').optional(),
  weightPercent: Joi.number().min(0).max(100).optional(),
  isBillable: Joi.boolean().optional(),
  billingPercent: Joi.number().min(0).max(100).optional(),
  billingAmount: Joi.number().min(0).optional(),
  status: Joi.string().valid('pending', 'in_progress', 'completed').optional(),
  sortOrder: Joi.number().optional(),
})

// ---- Task ----
const checklistItemSchema = Joi.object({
  _id: objectId.optional(),
  label: Joi.string().trim().min(1).max(300).required(),
  isDone: Joi.boolean().default(false),
})

const createTaskSchema = Joi.object({
  projectId: objectId.required(),
  milestoneId: objectId.allow(null, '').optional(),
  title: Joi.string().trim().min(2).max(200).required(),
  description: Joi.string().trim().max(2000).allow('', null).default(''),
  assigneeId: objectId.required(),
  executorType: Joi.string().valid('internal', 'subcon').default('internal'),
  subconSupplierId: objectId.allow(null, '').optional(),
  subconSpkNumber: Joi.string().trim().max(120).allow('', null).default(''),
  priority: Joi.string().valid('low', 'medium', 'high', 'urgent').default('medium'),
  status: Joi.string().valid('todo', 'in_progress', 'review', 'done').default('todo'),
  dueDate: Joi.date().iso().allow(null, '').optional(),
  checklists: Joi.array().items(checklistItemSchema).default([]),
  attachments: Joi.array().items(Joi.string().trim()).default([]),
})

const updateTaskSchema = Joi.object({
  milestoneId: objectId.allow(null, '').optional(),
  title: Joi.string().trim().min(2).max(200).optional(),
  description: Joi.string().trim().max(2000).allow('', null).optional(),
  assigneeId: objectId.optional(),
  executorType: Joi.string().valid('internal', 'subcon').optional(),
  subconSupplierId: objectId.allow(null, '').optional(),
  subconSpkNumber: Joi.string().trim().max(120).allow('', null).optional(),
  priority: Joi.string().valid('low', 'medium', 'high', 'urgent').optional(),
  status: Joi.string().valid('todo', 'in_progress', 'review', 'done').optional(),
  dueDate: Joi.date().iso().allow(null, '').optional(),
  checklists: Joi.array().items(checklistItemSchema).optional(),
  attachments: Joi.array().items(Joi.string().trim()).optional(),
})

const updateTaskStatusSchema = Joi.object({
  status: Joi.string().valid('todo', 'in_progress', 'review', 'done').required(),
})

// ---- Work Report ----
const createWorkReportSchema = Joi.object({
  taskId: objectId.allow(null, '').optional(),
  workType: Joi.string().valid('onsite', 'remote').default('onsite'),
  reportDate: Joi.date().iso().optional(),
  startTime: Joi.string().trim().max(10).allow('', null).default(''),
  endTime: Joi.string().trim().max(10).allow('', null).default(''),
  workSummary: Joi.string().trim().min(3).max(3000).required(),
  issuesFound: Joi.string().trim().max(2000).allow('', null).default(''),
  nextAction: Joi.string().trim().max(2000).allow('', null).default(''),
  progressNotes: Joi.string().trim().max(1000).allow('', null).default(''),
  attachments: Joi.array().items(Joi.string().trim()).default([]),
})

const updateWorkReportSchema = createWorkReportSchema.fork(['workSummary'], f => f.optional())

const reviewWorkReportSchema = Joi.object({
  pmNotes: Joi.string().trim().max(2000).allow('', null).default(''),
})

// ---- BAST ----
const supportingDocItemSchema = Joi.object({
  docType: Joi.string().valid('spk_po', 'delivery_order', 'test_commissioning', 'photo_evidence', 'other').default('other'),
  title: Joi.string().trim().min(1).max(200).required(),
  fileUrl: Joi.string().trim().min(1).max(1000).required(),
  uploadedAt: Joi.date().iso().optional(),
})

const createBastSchema = Joi.object({
  isFinal: Joi.boolean().default(true),
  handoverDate: Joi.date().iso().optional(),
  clientRepresentativeName: Joi.string().trim().min(2).max(150).required(),
  clientRepresentativeRole: Joi.string().trim().max(120).allow('', null).default(''),
  summary: Joi.string().trim().max(3000).allow('', null).default(''),
  punchListNotes: Joi.string().trim().max(2000).allow('', null).default(''),
  warrantyMonths: Joi.number().min(0).default(12),
  supportingDocs: Joi.array().items(supportingDocItemSchema).default([]),
})

const updateBastSchema = Joi.object({
  isFinal: Joi.boolean().optional(),
  handoverDate: Joi.date().iso().optional(),
  clientRepresentativeName: Joi.string().trim().min(2).max(150).optional(),
  clientRepresentativeRole: Joi.string().trim().max(120).allow('', null).optional(),
  summary: Joi.string().trim().max(3000).allow('', null).optional(),
  punchListNotes: Joi.string().trim().max(2000).allow('', null).optional(),
  warrantyMonths: Joi.number().min(0).optional(),
  supportingDocs: Joi.array().items(supportingDocItemSchema).optional(),
})

const signBastSchema = Joi.object({
  signedFileUrl: Joi.string().trim().min(1).max(1000).required().messages({
    'any.required': 'File scan BAST bertanda tangan wajib diunggah',
  }),
})

const rejectRabSchema = Joi.object({
  note: Joi.string().trim().min(3).max(500).required().messages({
    'any.required': 'Alasan penolakan RAB wajib diisi',
    'string.min': 'Alasan penolakan minimal 3 karakter',
  }),
})

const approveRabSchema = Joi.object({
  note: Joi.string().trim().max(500).allow('', null).default(''),
})

module.exports = {
  idParamSchema,
  projectIdParamSchema,
  projectNestedParamSchema,
  createProjectSchema,
  updateProjectSchema,
  updatePublicShareSchema,
  approveRabSchema,
  rejectRabSchema,
  createBoqSchema,
  updateBoqSchema,
  createMilestoneSchema,
  updateMilestoneSchema,
  createTaskSchema,
  updateTaskSchema,
  updateTaskStatusSchema,
  createWorkReportSchema,
  updateWorkReportSchema,
  reviewWorkReportSchema,
  createBastSchema,
  updateBastSchema,
  signBastSchema,
}
