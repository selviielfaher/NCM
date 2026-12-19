const Joi = require('joi')

const objectId = Joi.string().pattern(/^[0-9a-fA-F]{24}$/).messages({
  'string.pattern.base': 'Format ID tidak valid',
})

const idParamSchema = Joi.object({
  id: objectId.required(),
})

// ---- Client ----
const contactSchema = Joi.object({
  _id: objectId.optional(),
  name: Joi.string().trim().min(1).max(120).required(),
  role: Joi.string().trim().max(80).allow('', null).default(''),
  phone: Joi.string().trim().max(30).allow('', null).default(''),
  email: Joi.string().email().trim().lowercase().allow('', null).default(''),
  isPrimary: Joi.boolean().default(false),
})

const createClientSchema = Joi.object({
  companyName: Joi.string().trim().min(2).max(200).required(),
  industry: Joi.string().trim().max(100).allow('', null).default(''),
  npwp: Joi.string().trim().max(40).allow('', null).default(''),
  billingAddress: Joi.string().trim().max(500).allow('', null).default(''),
  siteAddress: Joi.string().trim().max(500).allow('', null).default(''),
  city: Joi.string().trim().max(100).allow('', null).default(''),
  phone: Joi.string().trim().max(30).allow('', null).default(''),
  email: Joi.string().email().trim().lowercase().allow('', null).default(''),
  contacts: Joi.array().items(contactSchema).default([]),
  ownerId: objectId.optional(),
  notes: Joi.string().trim().max(2000).allow('', null).default(''),
})

const updateClientSchema = createClientSchema.fork(['companyName'], field => field.optional())

// ---- Lead ----
const LEAD_STAGES = ['new', 'contacted', 'site_survey', 'proposal_sent', 'negotiation', 'won', 'lost']
const LEAD_SOURCES = ['referral', 'website', 'tender', 'repeat_order', 'cold_call', 'other']

const createLeadSchema = Joi.object({
  title: Joi.string().trim().min(2).max(200).required(),
  clientId: objectId.required(),
  stage: Joi.string().valid(...LEAD_STAGES).default('new'),
  source: Joi.string().valid(...LEAD_SOURCES).default('other'),
  estimatedValue: Joi.number().min(0).default(0),
  expectedCloseDate: Joi.date().iso().allow(null, '').optional(),
  nextFollowUpDate: Joi.date().iso().allow(null, '').optional(),
  lostReason: Joi.string().trim().max(500).allow('', null).default(''),
  ownerId: objectId.optional(),
})

const updateLeadSchema = createLeadSchema.fork(['title', 'clientId'], field => field.optional())

const updateLeadStageSchema = Joi.object({
  stage: Joi.string().valid(...LEAD_STAGES).required(),
  lostReason: Joi.string().trim().max(500).allow('', null).default(''),
})

const addLeadActivitySchema = Joi.object({
  type: Joi.string().valid('call', 'meeting', 'email', 'site_survey', 'note').required(),
  description: Joi.string().trim().min(2).max(2000).required(),
  activityDate: Joi.date().iso().optional(),
  attachments: Joi.array().items(Joi.string().trim()).default([]),
})

// ---- Quotation ----
const quotationItemSchema = Joi.object({
  itemType: Joi.string().valid('product', 'service').default('product'),
  itemId: objectId.allow(null, '').optional(),
  sku: Joi.string().trim().max(80).allow('', null).default(''),
  name: Joi.string().trim().min(1).max(200).required(),
  description: Joi.string().trim().max(4000).allow('', null).default(''),
  qty: Joi.number().min(1).required(),
  unit: Joi.string().trim().max(30).default('unit'),
  unitPrice: Joi.number().min(0).required(),
  discountPercent: Joi.number().min(0).max(100).default(0),
})

const createQuotationSchema = Joi.object({
  leadId: objectId.required(),
  clientId: objectId.optional(),
  issueDate: Joi.date().iso().optional(),
  validUntil: Joi.date().iso().required(),
  items: Joi.array().items(quotationItemSchema).min(1).required(),
  discountAmount: Joi.number().min(0).default(0),
  isTaxInclusive: Joi.boolean().default(false),
  taxPercent: Joi.number().min(0).max(100).default(11),
  termsAndConditions: Joi.string().trim().max(5000).allow('', null).default(''),
  subject: Joi.string().trim().max(300).allow('', null).default(''),
  attentionTo: Joi.string().trim().max(150).allow('', null).default(''),
  projectLocation: Joi.string().trim().max(150).allow('', null).default(''),
  paymentTerms: Joi.string().trim().max(2000).allow('', null).default(''),
  documentCity: Joi.string().trim().max(100).allow('', null).default('Cibinong'),
  includeSolutionAttachment: Joi.boolean().default(false),
  solutionAttachmentUrl: Joi.string().trim().max(500).allow('', null).default(null),
  solutionAttachmentName: Joi.string().trim().max(255).allow('', null).default(''),
})

const updateQuotationSchema = createQuotationSchema.fork(['leadId', 'validUntil', 'items'], field => field.optional())

const approvalNoteSchema = Joi.object({
  note: Joi.string().trim().max(1000).allow('', null).default(''),
})

const rejectQuotationSchema = Joi.object({
  note: Joi.string().trim().min(3).max(1000).required().messages({
    'any.required': 'Alasan penolakan wajib diisi',
    'string.min': 'Alasan penolakan minimal 3 karakter',
  }),
})

const reviseQuotationSchema = Joi.object({
  revisionReason: Joi.string().trim().min(3).max(1000).required().messages({
    'any.required': 'Alasan revisi wajib diisi',
    'string.min': 'Alasan revisi minimal 3 karakter',
  }),
  validUntil: Joi.date().iso().optional(),
  items: Joi.array().items(quotationItemSchema).min(1).optional(),
  discountAmount: Joi.number().min(0).optional(),
  isTaxInclusive: Joi.boolean().optional(),
  taxPercent: Joi.number().min(0).max(100).optional(),
  termsAndConditions: Joi.string().trim().max(5000).allow('', null).optional(),
  subject: Joi.string().trim().max(300).allow('', null).optional(),
  attentionTo: Joi.string().trim().max(150).allow('', null).optional(),
  projectLocation: Joi.string().trim().max(150).allow('', null).optional(),
  paymentTerms: Joi.string().trim().max(2000).allow('', null).optional(),
  documentCity: Joi.string().trim().max(100).allow('', null).optional(),
  includeSolutionAttachment: Joi.boolean().optional(),
  solutionAttachmentUrl: Joi.string().trim().max(500).allow('', null).optional(),
  solutionAttachmentName: Joi.string().trim().max(255).allow('', null).optional(),
})

const updateQuotationStatusSchema = Joi.object({
  status: Joi.string().valid('sent', 'accepted').required(),
  clientPoNumber: Joi.string().trim().max(120).allow('', null).optional(),
  clientPoUrl: Joi.string().trim().max(500).allow('', null).optional(),
})

// ---- Marketing Materials ----
const MARKETING_CATEGORIES = [
  'brochure',
  'datasheet',
  'company_profile',
  'presentation',
  'proposal_template',
  'video_link',
  'other',
]

const createMarketingMaterialSchema = Joi.object({
  title: Joi.string().trim().min(2).max(200).required(),
  category: Joi.string().valid(...MARKETING_CATEGORIES).default('brochure'),
  description: Joi.string().trim().max(2000).allow('', null).default(''),
  version: Joi.string().trim().max(30).default('v1.0'),
  fileUrl: Joi.string().trim().min(1).max(1000).required(),
  fileName: Joi.string().trim().max(255).allow('', null).default(''),
  fileSizeBytes: Joi.number().min(0).default(0),
  mimeType: Joi.string().trim().max(150).allow('', null).default(''),
  tags: Joi.array().items(Joi.string().trim()).default([]),
  isActive: Joi.boolean().default(true),
})

const updateMarketingMaterialSchema = createMarketingMaterialSchema.fork(
  ['title', 'fileUrl'],
  field => field.optional(),
)

module.exports = {
  idParamSchema,
  createClientSchema,
  updateClientSchema,
  createLeadSchema,
  updateLeadSchema,
  updateLeadStageSchema,
  addLeadActivitySchema,
  createQuotationSchema,
  updateQuotationSchema,
  approvalNoteSchema,
  rejectQuotationSchema,
  reviseQuotationSchema,
  updateQuotationStatusSchema,
  createMarketingMaterialSchema,
  updateMarketingMaterialSchema,
}
