import { defineStore } from 'pinia'
import hrisService from '@/services/hris.service'

export const useHrisStore = defineStore('hris', {
  state: () => ({
    employees: [],
    employeesMeta: { page: 1, limit: 20, total: 0 },
    selectedEmployee: null,
    attendances: [],
    attendancesMeta: { page: 1, limit: 20, total: 0 },
    leaves: [],
    leavesMeta: { page: 1, limit: 20, total: 0 },
    reports: [],
    reportsMeta: { page: 1, limit: 20, total: 0 },
    kpiList: [],
    kpiDashboard: { period: '', departments: [], employees: [] },
    payrolls: [],
    payrollsMeta: { page: 1, limit: 20, total: 0 },
    selectedPayroll: null,
    myPayslips: [],
    loading: false,
  }),

  actions: {
    async fetchEmployees(params = {}) {
      this.loading = true
      try {
        const res = await hrisService.getEmployees(params)
        this.employees = res.data || []
        this.employeesMeta = res.meta || { page: 1, limit: 20, total: this.employees.length }
        return res
      } finally {
        this.loading = false
      }
    },

    async fetchEmployeeById(id) {
      this.loading = true
      try {
        const res = await hrisService.getEmployeeById(id)
        this.selectedEmployee = res.data
        return res.data
      } finally {
        this.loading = false
      }
    },

    async fetchAttendances(params = {}) {
      this.loading = true
      try {
        const res = await hrisService.getAttendances(params)
        this.attendances = res.data || []
        this.attendancesMeta = res.meta || { page: 1, limit: 20, total: this.attendances.length }
        return res
      } finally {
        this.loading = false
      }
    },

    async fetchLeaves(params = {}) {
      this.loading = true
      try {
        const res = await hrisService.getLeaves(params)
        this.leaves = res.data || []
        this.leavesMeta = res.meta || { page: 1, limit: 20, total: this.leaves.length }
        return res
      } finally {
        this.loading = false
      }
    },

    async fetchReports(params = {}) {
      this.loading = true
      try {
        const res = await hrisService.getReports(params)
        this.reports = res.data || []
        this.reportsMeta = res.meta || { page: 1, limit: 20, total: this.reports.length }
        return res
      } finally {
        this.loading = false
      }
    },

    async fetchKpi(params = {}) {
      this.loading = true
      try {
        const res = await hrisService.getKpi(params)
        this.kpiList = res.data || []
        return this.kpiList
      } finally {
        this.loading = false
      }
    },

    async fetchKpiDashboard(params = {}) {
      this.loading = true
      try {
        const res = await hrisService.getKpiDashboard(params)
        this.kpiDashboard = res.data || { period: '', departments: [], employees: [] }
        return this.kpiDashboard
      } finally {
        this.loading = false
      }
    },

    async fetchPayrolls(params = {}) {
      this.loading = true
      try {
        const res = await hrisService.getPayrolls(params)
        this.payrolls = res.data || []
        this.payrollsMeta = res.meta || { page: 1, limit: 20, total: this.payrolls.length }
        return res
      } finally {
        this.loading = false
      }
    },

    async fetchPayrollById(id) {
      this.loading = true
      try {
        const res = await hrisService.getPayrollById(id)
        this.selectedPayroll = res.data
        return res.data
      } finally {
        this.loading = false
      }
    },

    async fetchMyPayslips() {
      this.loading = true
      try {
        const res = await hrisService.getMyPayslips()
        this.myPayslips = res.data || []
        return this.myPayslips
      } finally {
        this.loading = false
      }
    },
  },
})
