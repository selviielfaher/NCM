import api from '@/utils/api'

export const coreService = {
  // Users
  getUsers(params) {
    return api.get('/core/users', { params }).then(res => res.data)
  },
  getUserById(id) {
    return api.get(`/core/users/${id}`).then(res => res.data)
  },
  createUser(payload) {
    return api.post('/core/users', payload).then(res => res.data)
  },
  updateUser(id, payload) {
    return api.put(`/core/users/${id}`, payload).then(res => res.data)
  },
  deleteUser(id) {
    return api.delete(`/core/users/${id}`).then(res => res.data)
  },

  // Roles
  getRoles(params) {
    return api.get('/core/roles', { params }).then(res => res.data)
  },
  createRole(payload) {
    return api.post('/core/roles', payload).then(res => res.data)
  },
  updateRole(id, payload) {
    return api.put(`/core/roles/${id}`, payload).then(res => res.data)
  },
  deleteRole(id) {
    return api.delete(`/core/roles/${id}`).then(res => res.data)
  },

  // Audit Logs
  getAuditLogs(params) {
    return api.get('/core/audit-logs', { params }).then(res => res.data)
  },

  // Upload
  uploadFile(file, moduleName = 'core') {
    const formData = new FormData()
    formData.append('module', moduleName)
    formData.append('file', file)

    return api.post('/core/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }).then(res => res.data)
  },

  // Dashboards
  getExecutiveDashboard() {
    return api.get('/core/dashboard/executive').then(res => res.data)
  },
  getPersonalDashboard() {
    return api.get('/core/dashboard/personal').then(res => res.data)
  },

  // Delete Requests (ERP Approval Workflow)
  getDeleteRequests(params) {
    return api.get('/core/delete-requests', { params }).then(res => res.data)
  },
  createDeleteRequest(payload) {
    return api.post('/core/delete-requests', payload).then(res => res.data)
  },
  approveDeleteRequest(id, payload = {}) {
    return api.post(`/core/delete-requests/${id}/approve`, payload).then(res => res.data)
  },
  rejectDeleteRequest(id, payload = {}) {
    return api.post(`/core/delete-requests/${id}/reject`, payload).then(res => res.data)
  },
  getMeetingParticipants() {
    return api.get('/core/meetings/participants').then(res => res.data)
  },
  getMeetings(params) {
    return api.get('/core/meetings', { params }).then(res => res.data)
  },
  createMeeting(payload) {
    return api.post('/core/meetings', payload).then(res => res.data)
  },
  updateMeeting(id, payload) {
    return api.put(`/core/meetings/${id}`, payload).then(res => res.data)
  },
  deleteMeeting(id) {
    return api.delete(`/core/meetings/${id}`).then(res => res.data)
  },
}

export default coreService
