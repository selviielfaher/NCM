import api from '@/utils/api'

export const crmService = {
  // Clients
  getClients(params) {
    return api.get('/crm/clients', { params }).then(res => res.data)
  },
  getClientById(id) {
    return api.get(`/crm/clients/${id}`).then(res => res.data)
  },
  createClient(payload) {
    return api.post('/crm/clients', payload).then(res => res.data)
  },
  updateClient(id, payload) {
    return api.put(`/crm/clients/${id}`, payload).then(res => res.data)
  },
  deleteClient(id) {
    return api.delete(`/crm/clients/${id}`).then(res => res.data)
  },

  // Leads
  getLeads(params) {
    return api.get('/crm/leads', { params }).then(res => res.data)
  },
  getLeadById(id) {
    return api.get(`/crm/leads/${id}`).then(res => res.data)
  },
  createLead(payload) {
    return api.post('/crm/leads', payload).then(res => res.data)
  },
  updateLead(id, payload) {
    return api.put(`/crm/leads/${id}`, payload).then(res => res.data)
  },
  updateLeadStage(id, payload) {
    return api.patch(`/crm/leads/${id}/stage`, payload).then(res => res.data)
  },
  addLeadActivity(id, payload) {
    return api.post(`/crm/leads/${id}/activities`, payload).then(res => res.data)
  },
  convertLeadToProject(id) {
    return api.post(`/crm/leads/${id}/convert-to-project`).then(res => res.data)
  },
  deleteLead(id) {
    return api.delete(`/crm/leads/${id}`).then(res => res.data)
  },

  // Quotations
  getQuotations(params) {
    return api.get('/crm/quotations', { params }).then(res => res.data)
  },
  getQuotationById(id) {
    return api.get(`/crm/quotations/${id}`).then(res => res.data)
  },
  createQuotation(payload) {
    return api.post('/crm/quotations', payload).then(res => res.data)
  },
  updateQuotation(id, payload) {
    return api.put(`/crm/quotations/${id}`, payload).then(res => res.data)
  },
  submitQuotation(id) {
    return api.post(`/crm/quotations/${id}/submit`).then(res => res.data)
  },
  approveQuotation(id, payload = {}) {
    return api.post(`/crm/quotations/${id}/approve`, payload).then(res => res.data)
  },
  rejectQuotation(id, payload) {
    return api.post(`/crm/quotations/${id}/reject`, payload).then(res => res.data)
  },
  reviseQuotation(id, payload) {
    return api.post(`/crm/quotations/${id}/revise`, payload).then(res => res.data)
  },
  updateQuotationStatus(id, payload) {
    return api.patch(`/crm/quotations/${id}/status`, payload).then(res => res.data)
  },
  downloadQuotationPdf(id, params = {}) {
    return api.get(`/crm/quotations/${id}/pdf`, { responseType: 'blob', params })
  },

  // Marketing Tools Library
  getMarketingMaterials(params) {
    return api.get('/crm/marketing-materials', { params }).then(res => res.data)
  },
  createMarketingMaterial(payload) {
    return api.post('/crm/marketing-materials', payload).then(res => res.data)
  },
  updateMarketingMaterial(id, payload) {
    return api.put(`/crm/marketing-materials/${id}`, payload).then(res => res.data)
  },
  downloadMarketingMaterial(id) {
    return api.get(`/crm/marketing-materials/${id}/download`).then(res => res.data)
  },
  deleteMarketingMaterial(id) {
    return api.delete(`/crm/marketing-materials/${id}`).then(res => res.data)
  },
}

export default crmService
