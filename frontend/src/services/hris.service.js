import api from '@/utils/api'

export const hrisService = {
  // Employees
  getEmployees(params) {
    return api.get('/hris/employees', { params }).then(res => res.data)
  },
  getEmployeeById(id) {
    return api.get(`/hris/employees/${id}`).then(res => res.data)
  },
  createEmployee(payload) {
    return api.post('/hris/employees', payload).then(res => res.data)
  },
  updateEmployee(id, payload) {
    return api.put(`/hris/employees/${id}`, payload).then(res => res.data)
  },

  // Attendances
  getAttendances(params) {
    return api.get('/hris/attendances', { params }).then(res => res.data)
  },
  clockIn(payload) {
    return api.post('/hris/attendances/clock-in', payload).then(res => res.data)
  },
  clockOut(payload) {
    return api.post('/hris/attendances/clock-out', payload).then(res => res.data)
  },

  // Leaves
  getLeaves(params) {
    return api.get('/hris/leaves', { params }).then(res => res.data)
  },
  createLeave(payload) {
    return api.post('/hris/leaves', payload).then(res => res.data)
  },
  cancelLeave(id) {
    return api.patch(`/hris/leaves/${id}/cancel`).then(res => res.data)
  },
  approveLeave(id, payload = {}) {
    return api.post(`/hris/leaves/${id}/approve`, payload).then(res => res.data)
  },
  rejectLeave(id, payload = {}) {
    return api.post(`/hris/leaves/${id}/reject`, payload).then(res => res.data)
  },

  // Employee Reports
  getReports(params) {
    return api.get('/hris/reports', { params }).then(res => res.data)
  },
  getReportAutoSummary(params) {
    return api.get('/hris/reports/auto-summary', { params }).then(res => res.data)
  },
  getReportCompliance(params) {
    return api.get('/hris/reports/compliance', { params }).then(res => res.data)
  },
  exportReports(params) {
    return api.get('/hris/reports/export', { params, responseType: 'blob' })
  },
  createReport(payload) {
    return api.post('/hris/reports', payload).then(res => res.data)
  },
  updateReport(id, payload) {
    return api.put(`/hris/reports/${id}`, payload).then(res => res.data)
  },
  reviewReport(id, payload) {
    return api.patch(`/hris/reports/${id}/review`, payload).then(res => res.data)
  },

  // KPI
  getKpi(params) {
    return api.get('/hris/kpi', { params }).then(res => res.data)
  },
  createKpi(payload) {
    return api.post('/hris/kpi', payload).then(res => res.data)
  },
  updateKpi(id, payload) {
    return api.put(`/hris/kpi/${id}`, payload).then(res => res.data)
  },
  deleteKpi(id) {
    return api.delete(`/hris/kpi/${id}`).then(res => res.data)
  },
  getKpiDashboard(params) {
    return api.get('/hris/kpi/dashboard', { params }).then(res => res.data)
  },

  // Payrolls
  getPayrolls(params) {
    return api.get('/hris/payrolls', { params }).then(res => res.data)
  },
  generatePayroll(payload) {
    return api.post('/hris/payrolls/generate', payload).then(res => res.data)
  },
  getPayrollById(id) {
    return api.get(`/hris/payrolls/${id}`).then(res => res.data)
  },
  updatePayrollItem(itemId, payload) {
    return api.put(`/hris/payrolls/items/${itemId}`, payload).then(res => res.data)
  },
  submitPayroll(id) {
    return api.post(`/hris/payrolls/${id}/submit`).then(res => res.data)
  },
  approvePayroll(id, payload = {}) {
    return api.post(`/hris/payrolls/${id}/approve`, payload).then(res => res.data)
  },
  rejectPayroll(id, payload) {
    return api.post(`/hris/payrolls/${id}/reject`, payload).then(res => res.data)
  },
  payPayroll(id, payload) {
    return api.post(`/hris/payrolls/${id}/pay`, payload).then(res => res.data)
  },
  getMyPayslips() {
    return api.get('/hris/payrolls/my-slips').then(res => res.data)
  },
  downloadPayslipPdf(itemId) {
    return api.get(`/hris/payrolls/items/${itemId}/pdf`, { responseType: 'blob' })
  },

  // BPJS Config
  getBpjsConfig() {
    return api.get('/hris/bpjs-config').then(res => res.data)
  },
  updateBpjsConfig(payload) {
    return api.put('/hris/bpjs-config', payload).then(res => res.data)
  },
}

export default hrisService
