const Joi = require('joi')

const objectId = Joi.string().pattern(/^[0-9a-fA-F]{24}$/).messages({
  'string.pattern.base': 'Format ID tidak valid',
})

const departments = ['sales', 'project', 'engineering', 'warehouse', 'finance', 'hr', 'management']

const idParamSchema = Joi.object({ id: objectId.required() })
const itemIdParamSchema = Joi.object({ itemId: objectId.required() })

// ---- Employees ----
const createEmployeeSchema = Joi.object({
  userId: objectId.required(),
  fullName: Joi.string().trim().min(2).max(150).required(),
  department: Joi.string().valid(...departments).required(),
  position: Joi.string().trim().min(2).max(120).required(),
  employmentType: Joi.string().valid('permanent', 'contract', 'probation', 'freelance').default('permanent'),
  joinDate: Joi.date().iso().required(),
  resignDate: Joi.date().iso().allow(null, '').optional(),
  status: Joi.string().valid('active', 'inactive', 'resigned').default('active'),
  baseSalary: Joi.number().min(0).default(0),
  fixedAllowance: Joi.number().min(0).default(0),
  siteAllowancePerDay: Joi.number().min(0).default(0),
  bankName: Joi.string().trim().max(80).allow('', null).default(''),
  bankAccountNumber: Joi.string().trim().max(60).allow('', null).default(''),
  bankAccountHolder: Joi.string().trim().max(150).allow('', null).default(''),
  npwp: Joi.string().trim().max(40).allow('', null).default(''),
  ptkpStatus: Joi.string().trim().max(20).allow('', null).default('TK/0'),
  bpjsHealthNumber: Joi.string().trim().max(40).allow('', null).default(''),
  bpjsEmploymentNumber: Joi.string().trim().max(40).allow('', null).default(''),
  leaveBalance: Joi.number().min(0).default(12),
})

const updateEmployeeSchema = Joi.object({
  fullName: Joi.string().trim().min(2).max(150).optional(),
  department: Joi.string().valid(...departments).optional(),
  position: Joi.string().trim().min(2).max(120).optional(),
  employmentType: Joi.string().valid('permanent', 'contract', 'probation', 'freelance').optional(),
  joinDate: Joi.date().iso().optional(),
  resignDate: Joi.date().iso().allow(null, '').optional(),
  status: Joi.string().valid('active', 'inactive', 'resigned').optional(),
  baseSalary: Joi.number().min(0).optional(),
  fixedAllowance: Joi.number().min(0).optional(),
  siteAllowancePerDay: Joi.number().min(0).optional(),
  bankName: Joi.string().trim().max(80).allow('', null).optional(),
  bankAccountNumber: Joi.string().trim().max(60).allow('', null).optional(),
  bankAccountHolder: Joi.string().trim().max(150).allow('', null).optional(),
  npwp: Joi.string().trim().max(40).allow('', null).optional(),
  ptkpStatus: Joi.string().trim().max(20).allow('', null).optional(),
  bpjsHealthNumber: Joi.string().trim().max(40).allow('', null).optional(),
  bpjsEmploymentNumber: Joi.string().trim().max(40).allow('', null).optional(),
  leaveBalance: Joi.number().min(0).optional(),
})

// ---- Attendances ----
const clockInSchema = Joi.object({
  workType: Joi.string().valid('office', 'onsite_project', 'remote').default('remote'),
  projectId: objectId.allow(null, '').optional(),
  lat: Joi.number().min(-90).max(90).required(),
  lng: Joi.number().min(-180).max(180).required(),
  accuracyMeters: Joi.number().min(0).allow(null).optional(),
  photoUrl: Joi.string().trim().min(3).max(500).required(),
  notes: Joi.string().trim().max(500).allow('', null).default(''),
})

const clockOutSchema = Joi.object({
  lat: Joi.number().min(-90).max(90).required(),
  lng: Joi.number().min(-180).max(180).required(),
  accuracyMeters: Joi.number().min(0).allow(null).optional(),
  photoUrl: Joi.string().trim().min(3).max(500).required(),
  overtimeMinutes: Joi.number().min(0).default(0),
  notes: Joi.string().trim().max(500).allow('', null).optional(),
})

// ---- Leaves ----
const createLeaveSchema = Joi.object({
  leaveType: Joi.string().valid('annual', 'sick', 'unpaid', 'other').required(),
  startDate: Joi.date().iso().required(),
  endDate: Joi.date().iso().required(),
  reason: Joi.string().trim().min(3).max(1000).required(),
  attachmentUrl: Joi.string().trim().max(500).allow('', null).default(null),
})

const reviewLeaveSchema = Joi.object({
  reviewNote: Joi.string().trim().max(500).allow('', null).default(''),
})

// ---- Employee Reports ----
const createReportSchema = Joi.object({
  reportType: Joi.string().valid('daily', 'weekly', 'monthly').required(),
  periodStart: Joi.date().iso().required(),
  periodEnd: Joi.date().iso().required(),
  achievements: Joi.string().trim().min(3).max(4000).required(),
  tasksCompleted: Joi.array().items(Joi.string().trim().min(1).max(300)).default([]),
  blockers: Joi.string().trim().max(2000).allow('', null).default(''),
  nextPlan: Joi.string().trim().max(2000).allow('', null).default(''),
  attachments: Joi.array().items(Joi.string().trim().max(500)).default([]),
  status: Joi.string().valid('draft', 'submitted').default('submitted'),
})

const updateReportSchema = Joi.object({
  reportType: Joi.string().valid('daily', 'weekly', 'monthly').optional(),
  periodStart: Joi.date().iso().optional(),
  periodEnd: Joi.date().iso().optional(),
  achievements: Joi.string().trim().min(3).max(4000).optional(),
  tasksCompleted: Joi.array().items(Joi.string().trim().min(1).max(300)).optional(),
  blockers: Joi.string().trim().max(2000).allow('', null).optional(),
  nextPlan: Joi.string().trim().max(2000).allow('', null).optional(),
  attachments: Joi.array().items(Joi.string().trim().max(500)).optional(),
  status: Joi.string().valid('draft', 'submitted').optional(),
})

const reviewReportSchema = Joi.object({
  rating: Joi.number().integer().min(1).max(5).required(),
  reviewNote: Joi.string().trim().max(1000).allow('', null).default(''),
})

// ---- KPI ----
const createKpiSchema = Joi.object({
  period: Joi.string().trim().min(4).max(20).required(),
  scope: Joi.string().valid('individual', 'department').required(),
  department: Joi.string().valid(...departments).required(),
  employeeId: objectId.allow(null, '').optional(),
  title: Joi.string().trim().min(2).max(200).required(),
  unit: Joi.string().trim().max(30).default('%'),
  targetValue: Joi.number().min(0).required(),
  actualValue: Joi.number().min(0).default(0),
  weightPercent: Joi.number().min(0.01).max(100).required(),
  dataSource: Joi.string().valid('manual', 'crm_sales', 'project_completion', 'inventory_ops', 'finance_collection').default('manual'),
  notes: Joi.string().trim().max(1000).allow('', null).default(''),
})

const updateKpiSchema = Joi.object({
  title: Joi.string().trim().min(2).max(200).optional(),
  unit: Joi.string().trim().max(30).optional(),
  targetValue: Joi.number().min(0).optional(),
  actualValue: Joi.number().min(0).optional(),
  weightPercent: Joi.number().min(0.01).max(100).optional(),
  dataSource: Joi.string().valid('manual', 'crm_sales', 'project_completion', 'inventory_ops', 'finance_collection').optional(),
  notes: Joi.string().trim().max(1000).allow('', null).optional(),
})

// ---- Payroll ----
const generatePayrollSchema = Joi.object({
  period: Joi.string().pattern(/^\d{4}-\d{2}$/).required().messages({
    'string.pattern.base': 'Format periode wajib YYYY-MM (contoh: 2026-12)',
  }),
})

const updatePayrollItemSchema = Joi.object({
  fixedAllowance: Joi.number().min(0).optional(),
  siteAllowanceTotal: Joi.number().min(0).optional(),
  overtimePay: Joi.number().min(0).optional(),
  otherEarnings: Joi.number().min(0).optional(),
  cashAdvanceDeduction: Joi.number().min(0).optional(),
  unpaidLeaveDeduction: Joi.number().min(0).optional(),
  bpjsDeduction: Joi.number().min(0).optional(),
  taxPph21: Joi.number().min(0).optional(),
  otherDeductions: Joi.number().min(0).optional(),
  notes: Joi.string().trim().max(1000).allow('', null).optional(),
})

const approvePayrollSchema = Joi.object({
  note: Joi.string().trim().max(500).allow('', null).default(''),
})

const rejectPayrollSchema = Joi.object({
  note: Joi.string().trim().min(3).max(500).required(),
})

const payPayrollSchema = Joi.object({
  bankAccountId: objectId.required(),
  note: Joi.string().trim().max(500).allow('', null).default(''),
})

const updateBpjsConfigSchema = Joi.object({
  isEnabled: Joi.boolean().optional(),
  includeFixedAllowance: Joi.boolean().optional(),
  healthEmployeePercent: Joi.number().min(0).max(100).optional(),
  healthEmployerPercent: Joi.number().min(0).max(100).optional(),
  healthSalaryCap: Joi.number().min(0).optional(),
  jhtEmployeePercent: Joi.number().min(0).max(100).optional(),
  jhtEmployerPercent: Joi.number().min(0).max(100).optional(),
  jpEmployeePercent: Joi.number().min(0).max(100).optional(),
  jpEmployerPercent: Joi.number().min(0).max(100).optional(),
  jpSalaryCap: Joi.number().min(0).optional(),
  jkkPercent: Joi.number().min(0).max(100).optional(),
  jkmPercent: Joi.number().min(0).max(100).optional(),
  notes: Joi.string().trim().max(500).allow('', null).optional(),
})

module.exports = {
  idParamSchema,
  itemIdParamSchema,
  createEmployeeSchema,
  updateEmployeeSchema,
  clockInSchema,
  clockOutSchema,
  createLeaveSchema,
  reviewLeaveSchema,
  createReportSchema,
  updateReportSchema,
  reviewReportSchema,
  createKpiSchema,
  updateKpiSchema,
  generatePayrollSchema,
  updatePayrollItemSchema,
  approvePayrollSchema,
  rejectPayrollSchema,
  payPayrollSchema,
  updateBpjsConfigSchema,
}
