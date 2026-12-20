const express = require('express')
const ctrl = require('./hris.controller')
const {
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
} = require('./hris.validation')
const validate = require('../../middlewares/validate.middleware')
const { verifyToken } = require('../../middlewares/auth.middleware')
const { requirePermission } = require('../../middlewares/rbac.middleware')

const router = express.Router()

router.use(verifyToken)

// Employees
router.get('/employees', requirePermission('hris:employee:read'), ctrl.listEmployees)
router.get('/employees/:id', requirePermission('hris:employee:read'), validate(idParamSchema, 'params'), ctrl.getEmployeeById)
router.post('/employees', requirePermission('hris:employee:create'), validate(createEmployeeSchema), ctrl.createEmployee)
router.put('/employees/:id', requirePermission('hris:employee:update'), validate(idParamSchema, 'params'), validate(updateEmployeeSchema), ctrl.updateEmployee)

// Attendances
router.get('/attendances', requirePermission('hris:attendance:read'), ctrl.listAttendances)
router.post('/attendances/clock-in', requirePermission('hris:attendance:create'), validate(clockInSchema), ctrl.clockIn)
router.post('/attendances/clock-out', requirePermission('hris:attendance:create'), validate(clockOutSchema), ctrl.clockOut)

// Leaves
router.get('/leaves', requirePermission('hris:leave:read'), ctrl.listLeaves)
router.post('/leaves', requirePermission('hris:leave:create'), validate(createLeaveSchema), ctrl.createLeave)
router.patch('/leaves/:id/cancel', requirePermission('hris:leave:create'), validate(idParamSchema, 'params'), ctrl.cancelLeave)
router.post('/leaves/:id/approve', requirePermission('hris:leave:approve'), validate(idParamSchema, 'params'), validate(reviewLeaveSchema), ctrl.approveLeave)
router.post('/leaves/:id/reject', requirePermission('hris:leave:approve'), validate(idParamSchema, 'params'), validate(reviewLeaveSchema), ctrl.rejectLeave)

// Employee Reports
router.get('/reports/auto-summary', requirePermission('hris:report:create'), ctrl.getReportAutoSummary)
router.get('/reports/compliance', requirePermission('hris:report:read_all'), ctrl.getReportCompliance)
router.get('/reports/export', requirePermission('hris:report:read'), ctrl.exportReports)
router.get('/reports', requirePermission('hris:report:read'), ctrl.listReports)
router.post('/reports', requirePermission('hris:report:create'), validate(createReportSchema), ctrl.createReport)
router.put('/reports/:id', requirePermission('hris:report:update'), validate(idParamSchema, 'params'), validate(updateReportSchema), ctrl.updateReport)
router.patch('/reports/:id/review', requirePermission('hris:report:approve'), validate(idParamSchema, 'params'), validate(reviewReportSchema), ctrl.reviewReport)

// KPI
router.get('/kpi/dashboard', requirePermission('hris:kpi:read_all'), ctrl.getKpiDashboard)
router.get('/kpi', requirePermission('hris:kpi:read'), ctrl.listKpi)
router.post('/kpi', requirePermission('hris:kpi:create'), validate(createKpiSchema), ctrl.createKpi)
router.put('/kpi/:id', requirePermission('hris:kpi:update'), validate(idParamSchema, 'params'), validate(updateKpiSchema), ctrl.updateKpi)
router.delete('/kpi/:id', requirePermission('hris:kpi:delete'), validate(idParamSchema, 'params'), ctrl.deleteKpi)

// Payrolls
router.get('/payrolls/my-slips', requirePermission('hris:attendance:create'), ctrl.getMyPayslips)
router.get('/payrolls/items/:itemId/pdf', validate(itemIdParamSchema, 'params'), ctrl.exportPayslipPdf)
router.put('/payrolls/items/:itemId', requirePermission('hris:payroll:update'), validate(itemIdParamSchema, 'params'), validate(updatePayrollItemSchema), ctrl.updatePayrollItem)
router.get('/payrolls', requirePermission('hris:payroll:read'), ctrl.listPayrolls)
router.post('/payrolls/generate', requirePermission('hris:payroll:create'), validate(generatePayrollSchema), ctrl.generatePayroll)
router.get('/payrolls/:id', requirePermission('hris:payroll:read'), validate(idParamSchema, 'params'), ctrl.getPayrollById)
router.post('/payrolls/:id/submit', requirePermission('hris:payroll:update'), validate(idParamSchema, 'params'), ctrl.submitPayroll)
router.post('/payrolls/:id/approve', requirePermission('hris:payroll:approve'), validate(idParamSchema, 'params'), validate(approvePayrollSchema), ctrl.approvePayroll)
router.post('/payrolls/:id/reject', requirePermission('hris:payroll:approve'), validate(idParamSchema, 'params'), validate(rejectPayrollSchema), ctrl.rejectPayroll)
router.post('/payrolls/:id/pay', requirePermission('hris:payroll:update'), validate(idParamSchema, 'params'), validate(payPayrollSchema), ctrl.payPayroll)

// BPJS Settings
router.get('/bpjs-config', requirePermission('hris:payroll:read'), ctrl.getBpjsConfig)
router.put('/bpjs-config', requirePermission(['hris:payroll:update', 'hris:payroll:approve']), validate(updateBpjsConfigSchema), ctrl.updateBpjsConfig)

module.exports = router
