import { defineStore } from 'pinia'
import financeService from '@/services/finance.service'

export const useFinanceStore = defineStore('finance', {
  state: () => ({
    coaList: [],
    journals: [],
    journalsMeta: { page: 1, limit: 20, total: 0 },
    invoices: [],
    invoicesMeta: { page: 1, limit: 20, total: 0 },
    selectedInvoice: null,
    vendorBills: [],
    vendorBillsMeta: { page: 1, limit: 20, total: 0 },
    cashAdvances: [],
    cashAdvancesMeta: { page: 1, limit: 20, total: 0 },
    expenses: [],
    expensesMeta: { page: 1, limit: 20, total: 0 },
    commissionConfigs: [],
    commissions: [],
    pnlRows: [],
    pnlSummary: { totalRevenueExTax: 0, totalCost: 0, totalGrossProfit: 0, averageMarginPercent: 0 },
    loading: false,
  }),

  actions: {
    async fetchCoa(params = {}) {
      const res = await financeService.getCoa(params)
      this.coaList = res.data || []
      return this.coaList
    },

    async fetchJournals(params = {}) {
      this.loading = true
      try {
        const res = await financeService.getJournals(params)
        this.journals = res.data || []
        this.journalsMeta = res.meta || { page: 1, limit: 20, total: this.journals.length }
        return res
      } finally {
        this.loading = false
      }
    },

    async fetchInvoices(params = {}) {
      this.loading = true
      try {
        const res = await financeService.getInvoices(params)
        this.invoices = res.data || []
        this.invoicesMeta = res.meta || { page: 1, limit: 20, total: this.invoices.length }
        return res
      } finally {
        this.loading = false
      }
    },

    async fetchInvoiceById(id) {
      this.loading = true
      try {
        const res = await financeService.getInvoiceById(id)
        this.selectedInvoice = res.data
        return res.data
      } finally {
        this.loading = false
      }
    },

    async fetchVendorBills(params = {}) {
      this.loading = true
      try {
        const res = await financeService.getVendorBills(params)
        this.vendorBills = res.data || []
        this.vendorBillsMeta = res.meta || { page: 1, limit: 20, total: this.vendorBills.length }
        return res
      } finally {
        this.loading = false
      }
    },

    async fetchCashAdvances(params = {}) {
      this.loading = true
      try {
        const res = await financeService.getCashAdvances(params)
        this.cashAdvances = res.data || []
        this.cashAdvancesMeta = res.meta || { page: 1, limit: 20, total: this.cashAdvances.length }
        return res
      } finally {
        this.loading = false
      }
    },

    async fetchExpenses(params = {}) {
      this.loading = true
      try {
        const res = await financeService.getExpenses(params)
        this.expenses = res.data || []
        this.expensesMeta = res.meta || { page: 1, limit: 20, total: this.expenses.length }
        return res
      } finally {
        this.loading = false
      }
    },

    async fetchCommissionConfigs() {
      const res = await financeService.getCommissionConfigs()
      this.commissionConfigs = res.data || []
      return this.commissionConfigs
    },

    async fetchCommissions(params = {}) {
      this.loading = true
      try {
        const res = await financeService.getCommissions(params)
        this.commissions = res.data || []
        return this.commissions
      } finally {
        this.loading = false
      }
    },

    async fetchAllProjectsPnl(params = {}) {
      this.loading = true
      try {
        const res = await financeService.getAllProjectsPnl(params)
        this.pnlRows = res.data?.rows || []
        this.pnlSummary = res.data?.summary || { totalRevenueExTax: 0, totalCost: 0, totalGrossProfit: 0, averageMarginPercent: 0 }
        return res.data
      } finally {
        this.loading = false
      }
    },
  },
})
