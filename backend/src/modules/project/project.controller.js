const asyncHandler = require('../../utils/asyncHandler')
const { sendSuccess } = require('../../utils/apiResponse')
const projectService = require('./project.service')
const boqService = require('./projectBoq.service')
const milestoneService = require('./milestone.service')
const taskService = require('./task.service')
const workReportService = require('./workReport.service')
const bastService = require('./bast.service')
const { streamBastPdf } = require('./bastPdf.service')

const ctx = req => ({
  ipAddress: req.ip || req.connection?.remoteAddress || '',
  userAgent: req.headers['user-agent'] || '',
})

// ---- Projects ----
const listPendingLeads = asyncHandler(async (req, res) => {
  const data = await projectService.listPendingProjectLeads()
  return sendSuccess(res, { data })
})

const listProjects = asyncHandler(async (req, res) => {
  const { items, meta } = await projectService.listProjects(req.query, req.user)
  return sendSuccess(res, { message: 'Daftar proyek berhasil diambil', data: items, meta })
})

const getProjectById = asyncHandler(async (req, res) => {
  const data = await projectService.getProjectById(req.params.id, req.user)
  return sendSuccess(res, { message: 'Detail proyek berhasil diambil', data })
})

const createProject = asyncHandler(async (req, res) => {
  const data = await projectService.createProject(req.body, req.user, ctx(req))
  return sendSuccess(res, { statusCode: 201, message: 'Proyek baru berhasil dibuat', data })
})

const updateProject = asyncHandler(async (req, res) => {
  const data = await projectService.updateProject(req.params.id, req.body, req.user, ctx(req))
  return sendSuccess(res, { message: 'Proyek berhasil diperbarui', data })
})

const updatePublicShare = asyncHandler(async (req, res) => {
  const data = await projectService.updatePublicShare(req.params.id, req.body, req.user, ctx(req))
  return sendSuccess(res, { message: 'Pengaturan tautan publik klien berhasil diperbarui', data })
})

const deleteProject = asyncHandler(async (req, res) => {
  await projectService.deleteProject(req.params.id, req.user, ctx(req))
  return sendSuccess(res, { message: 'Proyek berhasil dihapus', data: null })
})

const submitProjectRab = asyncHandler(async (req, res) => {
  const data = await projectService.submitProjectRab(req.params.id, req.user, ctx(req))
  return sendSuccess(res, { message: 'RAB proyek diajukan untuk persetujuan Director', data })
})

const approveProjectRab = asyncHandler(async (req, res) => {
  const data = await projectService.approveProjectRab(req.params.id, req.body || {}, req.user, ctx(req))
  return sendSuccess(res, { message: 'RAB proyek disetujui Director', data })
})

const rejectProjectRab = asyncHandler(async (req, res) => {
  const data = await projectService.rejectProjectRab(req.params.id, req.body, req.user, ctx(req))
  return sendSuccess(res, { message: 'RAB proyek ditolak Director', data })
})

const getPublicProject = asyncHandler(async (req, res) => {
  const data = await projectService.getPublicProjectByToken(req.params.shareToken)
  return sendSuccess(res, { message: 'Progres proyek berhasil diambil', data })
})

// ---- BoQ ----
const listBoq = asyncHandler(async (req, res) => {
  const data = await boqService.listBoq(req.params.projectId, req.user)
  return sendSuccess(res, { message: 'Daftar BoQ proyek berhasil diambil', data })
})

const createBoq = asyncHandler(async (req, res) => {
  const data = await boqService.createBoq(req.params.projectId, req.body, req.user, ctx(req))
  return sendSuccess(res, { statusCode: 201, message: 'Item BoQ berhasil ditambahkan', data })
})

const updateBoq = asyncHandler(async (req, res) => {
  const data = await boqService.updateBoq(req.params.projectId, req.params.id, req.body, req.user, ctx(req))
  return sendSuccess(res, { message: 'Item BoQ berhasil diperbarui', data })
})

const deleteBoq = asyncHandler(async (req, res) => {
  await boqService.deleteBoq(req.params.projectId, req.params.id, req.user, ctx(req))
  return sendSuccess(res, { message: 'Item BoQ berhasil dihapus', data: null })
})

// ---- Milestones ----
const listMilestones = asyncHandler(async (req, res) => {
  const data = await milestoneService.listMilestones(req.params.projectId, req.user)
  return sendSuccess(res, { message: 'Daftar milestone proyek berhasil diambil', data })
})

const createMilestone = asyncHandler(async (req, res) => {
  const data = await milestoneService.createMilestone(req.params.projectId, req.body, req.user, ctx(req))
  return sendSuccess(res, { statusCode: 201, message: 'Milestone berhasil ditambahkan', data })
})

const updateMilestone = asyncHandler(async (req, res) => {
  const data = await milestoneService.updateMilestone(req.params.projectId, req.params.id, req.body, req.user, ctx(req))
  return sendSuccess(res, { message: 'Milestone berhasil diperbarui', data })
})

const deleteMilestone = asyncHandler(async (req, res) => {
  await milestoneService.deleteMilestone(req.params.projectId, req.params.id, req.user, ctx(req))
  return sendSuccess(res, { message: 'Milestone berhasil dihapus', data: null })
})

// ---- Tasks ----
const listTasks = asyncHandler(async (req, res) => {
  const { items, meta } = await taskService.listTasks(req.query, req.user)
  return sendSuccess(res, { message: 'Daftar task berhasil diambil', data: items, meta })
})

const createTask = asyncHandler(async (req, res) => {
  const data = await taskService.createTask(req.body, req.user, ctx(req))
  return sendSuccess(res, { statusCode: 201, message: 'Task baru berhasil dibuat', data })
})

const updateTask = asyncHandler(async (req, res) => {
  const data = await taskService.updateTask(req.params.id, req.body, req.user, ctx(req))
  return sendSuccess(res, { message: 'Task berhasil diperbarui', data })
})

const updateTaskStatus = asyncHandler(async (req, res) => {
  const data = await taskService.updateTaskStatus(req.params.id, req.body, req.user, ctx(req))
  return sendSuccess(res, { message: 'Status task berhasil diperbarui', data })
})

const deleteTask = asyncHandler(async (req, res) => {
  await taskService.deleteTask(req.params.id, req.user, ctx(req))
  return sendSuccess(res, { message: 'Task berhasil dihapus', data: null })
})

// ---- Work Reports ----
const listWorkReports = asyncHandler(async (req, res) => {
  const data = await workReportService.listWorkReports(req.params.projectId, req.user)
  return sendSuccess(res, { message: 'Daftar work report berhasil diambil', data })
})

const createWorkReport = asyncHandler(async (req, res) => {
  const data = await workReportService.createWorkReport(req.params.projectId, req.body, req.user, ctx(req))
  return sendSuccess(res, { statusCode: 201, message: 'Work report berhasil dibuat', data })
})

const updateWorkReport = asyncHandler(async (req, res) => {
  const data = await workReportService.updateWorkReport(req.params.projectId, req.params.id, req.body, req.user, ctx(req))
  return sendSuccess(res, { message: 'Work report berhasil diperbarui', data })
})

const reviewWorkReport = asyncHandler(async (req, res) => {
  const data = await workReportService.reviewWorkReport(req.params.projectId, req.params.id, req.body || {}, req.user, ctx(req))
  return sendSuccess(res, { message: 'Work report berhasil di-review', data })
})

const deleteWorkReport = asyncHandler(async (req, res) => {
  await workReportService.deleteWorkReport(req.params.projectId, req.params.id, req.user, ctx(req))
  return sendSuccess(res, { message: 'Work report berhasil dihapus', data: null })
})

// ---- BAST ----
const getBastSupportingPool = asyncHandler(async (req, res) => {
  const data = await bastService.getBastSupportingPool(req.params.projectId, req.user)
  return sendSuccess(res, { data })
})

const listBast = asyncHandler(async (req, res) => {
  const data = await bastService.listBast(req.params.projectId, req.user)
  return sendSuccess(res, { message: 'Daftar BAST proyek berhasil diambil', data })
})

const createBast = asyncHandler(async (req, res) => {
  const data = await bastService.createBast(req.params.projectId, req.body, req.user, ctx(req))
  return sendSuccess(res, { statusCode: 201, message: 'Draft BAST berhasil dibuat', data })
})

const updateBast = asyncHandler(async (req, res) => {
  const data = await bastService.updateBast(req.params.projectId, req.params.id, req.body, req.user, ctx(req))
  return sendSuccess(res, { message: 'Draft BAST berhasil diperbarui', data })
})

const deleteBast = asyncHandler(async (req, res) => {
  const data = await bastService.deleteBast(req.params.projectId, req.params.id, req.user, ctx(req))
  return sendSuccess(res, { message: 'Draft BAST berhasil dihapus', data })
})

const signBast = asyncHandler(async (req, res) => {
  const data = await bastService.signBast(req.params.projectId, req.params.id, req.body, req.user, ctx(req))
  return sendSuccess(res, { message: 'BAST berhasil ditandai signed', data })
})

const exportBastPdf = asyncHandler(async (req, res) => {
  const bast = await bastService.getBastForPdf(req.params.projectId, req.params.id, req.user)
  return streamBastPdf(res, bast)
})

module.exports = {
  listPendingLeads,
  listProjects,
  getProjectById,
  createProject,
  updateProject,
  updatePublicShare,
  deleteProject,
  getPublicProject,
  submitProjectRab,
  approveProjectRab,
  rejectProjectRab,
  listBoq,
  createBoq,
  updateBoq,
  deleteBoq,
  listMilestones,
  createMilestone,
  updateMilestone,
  deleteMilestone,
  listTasks,
  createTask,
  updateTask,
  updateTaskStatus,
  deleteTask,
  listWorkReports,
  createWorkReport,
  updateWorkReport,
  reviewWorkReport,
  deleteWorkReport,
  getBastSupportingPool,
  listBast,
  createBast,
  updateBast,
  deleteBast,
  signBast,
  exportBastPdf,
}
