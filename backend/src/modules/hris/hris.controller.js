const asyncHandler = require('../../utils/asyncHandler')
const { sendSuccess } = require('../../utils/apiResponse')
const empAttService = require('./employeeAttendance.service')
const leaveReportKpiService = require('./leaveReportKpi.service')
const payrollService = require('./payroll.service')
const { streamPayslipPdf } = require('./payslipPdf.service')
const { streamReportsExcel, streamReportsPdf } = require('./reportExport.service')

const reqContext = req => ({
  ipAddress: req.ip,
  userAgent: req.get('user-agent') || '',
})

// ---- Employees ----
const listEmployees = asyncHandler(async (req, res) => {
  const { items, meta } = await empAttService.listEmployees(req.query, req.user)
  return sendSuccess(res, { data: items, meta })
})

const getEmployeeById = asyncHandler(async (req, res) => {
  const data = await empAttService.getEmployeeById(req.params.id, req.user)
  return sendSuccess(res, { data })
})

const createEmployee = asyncHandler(async (req, res) => {
  const data = await empAttService.createEmployee(req.body, req.user, reqContext(req))
  return sendSuccess(res, { statusCode: 201, message: 'Data karyawan berhasil ditambahkan', data })
})

const updateEmployee = asyncHandler(async (req, res) => {
  const data = await empAttService.updateEmployee(req.params.id, req.body, req.user, reqContext(req))
  return sendSuccess(res, { message: 'Data karyawan berhasil diperbarui', data })
})

// ---- Attendances ----
const listAttendances = asyncHandler(async (req, res) => {
  const { items, meta } = await empAttService.listAttendances(req.query, req.user)
  return sendSuccess(res, { data: items, meta })
})

const clockIn = asyncHandler(async (req, res) => {
  const data = await empAttService.clockIn(req.body, req.user, reqContext(req))
  return sendSuccess(res, { statusCode: 201, message: 'Check-In berhasil dicatat', data })
})

const clockOut = asyncHandler(async (req, res) => {
  const data = await empAttService.clockOut(req.body, req.user, reqContext(req))
  return sendSuccess(res, { message: 'Check-Out berhasil dicatat', data })
})

// ---- Leaves ----
const listLeaves = asyncHandler(async (req, res) => {
  const { items, meta } = await leaveReportKpiService.listLeaves(req.query, req.user)
  return sendSuccess(res, { data: items, meta })
})

const createLeave = asyncHandler(async (req, res) => {
  const data = await leaveReportKpiService.createLeave(req.body, req.user, reqContext(req))
  return sendSuccess(res, { statusCode: 201, message: 'Pengajuan cuti/izin berhasil dikirim', data })
})

const cancelLeave = asyncHandler(async (req, res) => {
  const data = await leaveReportKpiService.cancelLeave(req.params.id, req.user, reqContext(req))
  return sendSuccess(res, { message: 'Pengajuan cuti dibatalkan', data })
})

const approveLeave = asyncHandler(async (req, res) => {
  const data = await leaveReportKpiService.approveLeave(req.params.id, req.body, req.user, reqContext(req))
  return sendSuccess(res, { message: 'Pengajuan cuti disetujui', data })
})

const rejectLeave = asyncHandler(async (req, res) => {
  const data = await leaveReportKpiService.rejectLeave(req.params.id, req.body, req.user, reqContext(req))
  return sendSuccess(res, { message: 'Pengajuan cuti ditolak', data })
})

// ---- Employee Reports ----
const listReports = asyncHandler(async (req, res) => {
  const { items, meta } = await leaveReportKpiService.listReports(req.query, req.user)
  return sendSuccess(res, { data: items, meta })
})

const createReport = asyncHandler(async (req, res) => {
  const data = await leaveReportKpiService.createReport(req.body, req.user, reqContext(req))
  return sendSuccess(res, { statusCode: 201, message: 'Work report karyawan berhasil disimpan', data })
})

const updateReport = asyncHandler(async (req, res) => {
  const data = await leaveReportKpiService.updateReport(req.params.id, req.body, req.user, reqContext(req))
  return sendSuccess(res, { message: 'Work report karyawan berhasil diperbarui', data })
})

const reviewReport = asyncHandler(async (req, res) => {
  const data = await leaveReportKpiService.reviewReport(req.params.id, req.body, req.user, reqContext(req))
  return sendSuccess(res, { message: 'Work report berhasil direview', data })
})

const getReportAutoSummary = asyncHandler(async (req, res) => {
  const data = await leaveReportKpiService.getReportAutoSummaryForActor(req.query, req.user)
  return sendSuccess(res, { data })
})

const getReportCompliance = asyncHandler(async (req, res) => {
  const data = await leaveReportKpiService.getReportCompliance(req.query)
  return sendSuccess(res, { data })
})

const exportReports = asyncHandler(async (req, res) => {
  const format = String(req.query.format || 'xlsx').toLowerCase()
  const { reports, compliance } = await leaveReportKpiService.getReportsForExport(req.query, req.user)
  if (format === 'pdf')
    return streamReportsPdf(res, { reports, compliance, filters: req.query })
  return streamReportsExcel(res, { reports, compliance, filters: req.query })
})

// ---- KPI ----
const listKpi = asyncHandler(async (req, res) => {
  const data = await leaveReportKpiService.listKpi(req.query, req.user)
  return sendSuccess(res, { data })
})

const createKpi = asyncHandler(async (req, res) => {
  const data = await leaveReportKpiService.createKpi(req.body, req.user, reqContext(req))
  return sendSuccess(res, { statusCode: 201, message: 'Target KPI berhasil ditambahkan', data })
})

const updateKpi = asyncHandler(async (req, res) => {
  const data = await leaveReportKpiService.updateKpi(req.params.id, req.body, req.user, reqContext(req))
  return sendSuccess(res, { message: 'KPI berhasil diperbarui', data })
})

const deleteKpi = asyncHandler(async (req, res) => {
  const data = await leaveReportKpiService.deleteKpi(req.params.id, req.user, reqContext(req))
  return sendSuccess(res, { message: 'KPI berhasil dihapus', data })
})

const getKpiDashboard = asyncHandler(async (req, res) => {
  const data = await leaveReportKpiService.getKpiDashboard(req.query)
  return sendSuccess(res, { data })
})

// ---- Payrolls ----
const listPayrolls = asyncHandler(async (req, res) => {
  const { items, meta } = await payrollService.listPayrolls(req.query)
  return sendSuccess(res, { data: items, meta })
})

const generatePayroll = asyncHandler(async (req, res) => {
  const data = await payrollService.generatePayroll(req.body, req.user, reqContext(req))
  return sendSuccess(res, { statusCode: 201, message: 'Draft payroll bulanan berhasil digenerate', data })
})

const getPayrollById = asyncHandler(async (req, res) => {
  const data = await payrollService.getPayrollById(req.params.id)
  return sendSuccess(res, { data })
})

const updatePayrollItem = asyncHandler(async (req, res) => {
  const data = await payrollService.updatePayrollItem(req.params.itemId, req.body, req.user, reqContext(req))
  return sendSuccess(res, { message: 'Komponen slip gaji berhasil diperbarui', data })
})

const submitPayroll = asyncHandler(async (req, res) => {
  const data = await payrollService.submitPayroll(req.params.id, req.user, reqContext(req))
  return sendSuccess(res, { message: 'Payroll diajukan untuk persetujuan Director', data })
})

const approvePayroll = asyncHandler(async (req, res) => {
  const data = await payrollService.approvePayroll(req.params.id, req.body, req.user, reqContext(req))
  return sendSuccess(res, { message: 'Payroll disetujui Director', data })
})

const rejectPayroll = asyncHandler(async (req, res) => {
  const data = await payrollService.rejectPayroll(req.params.id, req.body, req.user, reqContext(req))
  return sendSuccess(res, { message: 'Payroll ditolak Director', data })
})

const payPayroll = asyncHandler(async (req, res) => {
  const data = await payrollService.payPayroll(req.params.id, req.body, req.user, reqContext(req))
  return sendSuccess(res, { message: 'Payroll berhasil dibayarkan & Jurnal otomatis tercatat', data })
})

const getMyPayslips = asyncHandler(async (req, res) => {
  const data = await payrollService.getMyPayslips(req.user)
  return sendSuccess(res, { data })
})

const exportPayslipPdf = asyncHandler(async (req, res) => {
  const item = await payrollService.getPayrollItemForPdf(req.params.itemId, req.user)
  streamPayslipPdf(res, item)
})

const getBpjsConfig = asyncHandler(async (req, res) => {
  const data = await payrollService.getBpjsConfig()
  return sendSuccess(res, { data })
})

const updateBpjsConfig = asyncHandler(async (req, res) => {
  const data = await payrollService.updateBpjsConfig(req.body, req.user, reqContext(req))
  return sendSuccess(res, { message: 'Pengaturan tarif BPJS berhasil disimpan', data })
})

module.exports = {
  listEmployees,
  getEmployeeById,
  createEmployee,
  updateEmployee,
  listAttendances,
  clockIn,
  clockOut,
  listLeaves,
  createLeave,
  cancelLeave,
  approveLeave,
  rejectLeave,
  listReports,
  getReportAutoSummary,
  getReportCompliance,
  exportReports,
  createReport,
  updateReport,
  reviewReport,
  listKpi,
  createKpi,
  updateKpi,
  deleteKpi,
  getKpiDashboard,
  listPayrolls,
  generatePayroll,
  getPayrollById,
  updatePayrollItem,
  submitPayroll,
  approvePayroll,
  rejectPayroll,
  payPayroll,
  getMyPayslips,
  exportPayslipPdf,
  getBpjsConfig,
  updateBpjsConfig,
}
