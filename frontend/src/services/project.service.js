import axios from 'axios'
import api, { API_BASE_URL } from '@/utils/api'

export const projectService = {
  // Projects
  getPendingLeads() {
    return api.get('/project/pending-leads').then(res => res.data)
  },
  getProjects(params) {
    return api.get('/project/projects', { params }).then(res => res.data)
  },
  getProjectById(id) {
    return api.get(`/project/projects/${id}`).then(res => res.data)
  },
  createProject(payload) {
    return api.post('/project/projects', payload).then(res => res.data)
  },
  updateProject(id, payload) {
    return api.put(`/project/projects/${id}`, payload).then(res => res.data)
  },
  updatePublicShare(id, payload) {
    return api.patch(`/project/projects/${id}/public-share`, payload).then(res => res.data)
  },
  submitProjectRab(id) {
    return api.post(`/project/projects/${id}/rab/submit`).then(res => res.data)
  },
  approveProjectRab(id, payload = {}) {
    return api.post(`/project/projects/${id}/rab/approve`, payload).then(res => res.data)
  },
  rejectProjectRab(id, payload) {
    return api.post(`/project/projects/${id}/rab/reject`, payload).then(res => res.data)
  },
  deleteProject(id) {
    return api.delete(`/project/projects/${id}`).then(res => res.data)
  },

  // BoQ
  getBoq(projectId) {
    return api.get(`/project/projects/${projectId}/boq`).then(res => res.data)
  },
  createBoq(projectId, payload) {
    return api.post(`/project/projects/${projectId}/boq`, payload).then(res => res.data)
  },
  updateBoq(projectId, id, payload) {
    return api.put(`/project/projects/${projectId}/boq/${id}`, payload).then(res => res.data)
  },
  deleteBoq(projectId, id) {
    return api.delete(`/project/projects/${projectId}/boq/${id}`).then(res => res.data)
  },

  // Milestones
  getMilestones(projectId) {
    return api.get(`/project/projects/${projectId}/milestones`).then(res => res.data)
  },
  createMilestone(projectId, payload) {
    return api.post(`/project/projects/${projectId}/milestones`, payload).then(res => res.data)
  },
  updateMilestone(projectId, id, payload) {
    return api.put(`/project/projects/${projectId}/milestones/${id}`, payload).then(res => res.data)
  },
  deleteMilestone(projectId, id) {
    return api.delete(`/project/projects/${projectId}/milestones/${id}`).then(res => res.data)
  },

  // Tasks
  getTasks(params) {
    return api.get('/project/tasks', { params }).then(res => res.data)
  },
  createTask(payload) {
    return api.post('/project/tasks', payload).then(res => res.data)
  },
  updateTask(id, payload) {
    return api.put(`/project/tasks/${id}`, payload).then(res => res.data)
  },
  updateTaskStatus(id, status) {
    return api.patch(`/project/tasks/${id}/status`, { status }).then(res => res.data)
  },
  deleteTask(id) {
    return api.delete(`/project/tasks/${id}`).then(res => res.data)
  },

  // Work Reports
  getWorkReports(projectId) {
    return api.get(`/project/projects/${projectId}/work-reports`).then(res => res.data)
  },
  createWorkReport(projectId, payload) {
    return api.post(`/project/projects/${projectId}/work-reports`, payload).then(res => res.data)
  },
  updateWorkReport(projectId, id, payload) {
    return api.put(`/project/projects/${projectId}/work-reports/${id}`, payload).then(res => res.data)
  },
  reviewWorkReport(projectId, id, payload) {
    return api.patch(`/project/projects/${projectId}/work-reports/${id}/review`, payload).then(res => res.data)
  },
  deleteWorkReport(projectId, id) {
    return api.delete(`/project/projects/${projectId}/work-reports/${id}`).then(res => res.data)
  },

  // BAST
  getBastSupportingPool(projectId) {
    return api.get(`/project/projects/${projectId}/bast-supporting-pool`).then(res => res.data)
  },
  getBast(projectId) {
    return api.get(`/project/projects/${projectId}/bast`).then(res => res.data)
  },
  createBast(projectId, payload) {
    return api.post(`/project/projects/${projectId}/bast`, payload).then(res => res.data)
  },
  updateBast(projectId, id, payload) {
    return api.put(`/project/projects/${projectId}/bast/${id}`, payload).then(res => res.data)
  },
  deleteBast(projectId, id) {
    return api.delete(`/project/projects/${projectId}/bast/${id}`).then(res => res.data)
  },
  signBast(projectId, id, payload) {
    return api.patch(`/project/projects/${projectId}/bast/${id}/sign`, payload).then(res => res.data)
  },
  downloadBastPdf(projectId, id) {
    return api.get(`/project/projects/${projectId}/bast/${id}/pdf`, { responseType: 'blob' })
  },

  // Public Client Progress Micro-site (tanpa token auth)
  getPublicProject(shareToken) {
    return axios.get(`${API_BASE_URL}/public/projects/${shareToken}`).then(res => res.data)
  },
}

export default projectService
