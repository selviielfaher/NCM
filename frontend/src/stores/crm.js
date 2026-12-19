import { defineStore } from 'pinia'
import crmService from '@/services/crm.service'

export const useCrmStore = defineStore('crm', {
  state: () => ({
    clients: [],
    clientsMeta: { page: 1, limit: 20, total: 0 },
    selectedClient: null,
    leads: [],
    leadsMeta: { page: 1, limit: 20, total: 0 },
    selectedLead: null,
    quotations: [],
    quotationsMeta: { page: 1, limit: 20, total: 0 },
    selectedQuotation: null,
    marketingMaterials: [],
    marketingMaterialsMeta: { page: 1, limit: 20, total: 0 },
    loading: false,
  }),

  actions: {
    async fetchClients(params = {}) {
      this.loading = true
      try {
        const res = await crmService.getClients(params)
        this.clients = res.data || []
        this.clientsMeta = res.meta || { page: 1, limit: 20, total: this.clients.length }
        return res
      } finally {
        this.loading = false
      }
    },

    async fetchClientById(id) {
      this.loading = true
      try {
        const res = await crmService.getClientById(id)
        this.selectedClient = res.data
        return res.data
      } finally {
        this.loading = false
      }
    },

    async fetchLeads(params = {}) {
      this.loading = true
      try {
        const res = await crmService.getLeads(params)
        this.leads = res.data || []
        this.leadsMeta = res.meta || { page: 1, limit: 20, total: this.leads.length }
        return res
      } finally {
        this.loading = false
      }
    },

    async fetchLeadById(id) {
      this.loading = true
      try {
        const res = await crmService.getLeadById(id)
        this.selectedLead = res.data
        return res.data
      } finally {
        this.loading = false
      }
    },

    async fetchQuotations(params = {}) {
      this.loading = true
      try {
        const res = await crmService.getQuotations(params)
        this.quotations = res.data || []
        this.quotationsMeta = res.meta || { page: 1, limit: 20, total: this.quotations.length }
        return res
      } finally {
        this.loading = false
      }
    },

    async fetchQuotationById(id) {
      this.loading = true
      try {
        const res = await crmService.getQuotationById(id)
        this.selectedQuotation = res.data
        return res.data
      } finally {
        this.loading = false
      }
    },

    async fetchMarketingMaterials(params = {}) {
      this.loading = true
      try {
        const res = await crmService.getMarketingMaterials(params)
        this.marketingMaterials = res.data || []
        this.marketingMaterialsMeta = res.meta || { page: 1, limit: 20, total: this.marketingMaterials.length }
        return res
      } finally {
        this.loading = false
      }
    },
  },
})
