const express = require('express')
const ctrl = require('./project.controller')
const {
  idParamSchema,
  projectIdParamSchema,
  projectNestedParamSchema,
  createProjectSchema,
  updateProjectSchema,
  updatePublicShareSchema,
  approveRabSchema,
  rejectRabSchema,
  createBoqSchema,
  updateBoqSchema,
  createMilestoneSchema,
  updateMilestoneSchema,
  createTaskSchema,
  updateTaskSchema,
  updateTaskStatusSchema,
  createWorkReportSchema,
  updateWorkReportSchema,
  reviewWorkReportSchema,
  createBastSchema,
  updateBastSchema,
  signBastSchema,
} = require('./project.validation')
const validate = require('../../middlewares/validate.middleware')
const { verifyToken } = require('../../middlewares/auth.middleware')
const { requirePermission } = require('../../middlewares/rbac.middleware')

const router = express.Router()

router.use(verifyToken)

// Projects
router.get('/pending-leads', requirePermission('project:project:create'), ctrl.listPendingLeads)
router.get('/projects', requirePermission('project:project:read'), ctrl.listProjects)
router.get('/projects/:id', requirePermission('project:project:read'), validate(idParamSchema, 'params'), ctrl.getProjectById)
router.post('/projects', requirePermission('project:project:create'), validate(createProjectSchema), ctrl.createProject)
router.put('/projects/:id', requirePermission('project:project:update'), validate(idParamSchema, 'params'), validate(updateProjectSchema), ctrl.updateProject)
router.patch('/projects/:id/public-share', requirePermission('project:project:update'), validate(idParamSchema, 'params'), validate(updatePublicShareSchema), ctrl.updatePublicShare)
router.post('/projects/:id/rab/submit', requirePermission('project:project:update'), validate(idParamSchema, 'params'), ctrl.submitProjectRab)
router.post('/projects/:id/rab/approve', requirePermission('core:dashboard:executive'), validate(idParamSchema, 'params'), validate(approveRabSchema), ctrl.approveProjectRab)
router.post('/projects/:id/rab/reject', requirePermission('core:dashboard:executive'), validate(idParamSchema, 'params'), validate(rejectRabSchema), ctrl.rejectProjectRab)
router.delete('/projects/:id', requirePermission('project:project:delete'), validate(idParamSchema, 'params'), ctrl.deleteProject)

// BoQ
router.get('/projects/:projectId/boq', requirePermission('project:boq:read'), validate(projectIdParamSchema, 'params'), ctrl.listBoq)
router.post('/projects/:projectId/boq', requirePermission('project:boq:create'), validate(projectIdParamSchema, 'params'), validate(createBoqSchema), ctrl.createBoq)
router.put('/projects/:projectId/boq/:id', requirePermission('project:boq:update'), validate(projectNestedParamSchema, 'params'), validate(updateBoqSchema), ctrl.updateBoq)
router.delete('/projects/:projectId/boq/:id', requirePermission('project:boq:delete'), validate(projectNestedParamSchema, 'params'), ctrl.deleteBoq)

// Milestones
router.get('/projects/:projectId/milestones', requirePermission('project:milestone:read'), validate(projectIdParamSchema, 'params'), ctrl.listMilestones)
router.post('/projects/:projectId/milestones', requirePermission('project:milestone:create'), validate(projectIdParamSchema, 'params'), validate(createMilestoneSchema), ctrl.createMilestone)
router.put('/projects/:projectId/milestones/:id', requirePermission('project:milestone:update'), validate(projectNestedParamSchema, 'params'), validate(updateMilestoneSchema), ctrl.updateMilestone)
router.delete('/projects/:projectId/milestones/:id', requirePermission('project:milestone:delete'), validate(projectNestedParamSchema, 'params'), ctrl.deleteMilestone)

// Tasks
router.get('/tasks', requirePermission('project:task:read'), ctrl.listTasks)
router.post('/tasks', requirePermission('project:task:create'), validate(createTaskSchema), ctrl.createTask)
router.put('/tasks/:id', requirePermission('project:task:update'), validate(idParamSchema, 'params'), validate(updateTaskSchema), ctrl.updateTask)
router.patch('/tasks/:id/status', requirePermission('project:task:update'), validate(idParamSchema, 'params'), validate(updateTaskStatusSchema), ctrl.updateTaskStatus)
router.delete('/tasks/:id', requirePermission('project:task:delete'), validate(idParamSchema, 'params'), ctrl.deleteTask)

// Work Reports
router.get('/projects/:projectId/work-reports', requirePermission('project:work_report:read'), validate(projectIdParamSchema, 'params'), ctrl.listWorkReports)
router.post('/projects/:projectId/work-reports', requirePermission('project:work_report:create'), validate(projectIdParamSchema, 'params'), validate(createWorkReportSchema), ctrl.createWorkReport)
router.put('/projects/:projectId/work-reports/:id', requirePermission('project:work_report:update'), validate(projectNestedParamSchema, 'params'), validate(updateWorkReportSchema), ctrl.updateWorkReport)
router.patch('/projects/:projectId/work-reports/:id/review', requirePermission('project:work_report:approve'), validate(projectNestedParamSchema, 'params'), validate(reviewWorkReportSchema), ctrl.reviewWorkReport)
router.delete('/projects/:projectId/work-reports/:id', requirePermission('project:work_report:delete'), validate(projectNestedParamSchema, 'params'), ctrl.deleteWorkReport)

// BAST
router.get('/projects/:projectId/bast-supporting-pool', requirePermission('project:bast:read'), validate(projectIdParamSchema, 'params'), ctrl.getBastSupportingPool)
router.get('/projects/:projectId/bast', requirePermission('project:bast:read'), validate(projectIdParamSchema, 'params'), ctrl.listBast)
router.post('/projects/:projectId/bast', requirePermission('project:bast:create'), validate(projectIdParamSchema, 'params'), validate(createBastSchema), ctrl.createBast)
router.put('/projects/:projectId/bast/:id', requirePermission('project:bast:update'), validate(projectNestedParamSchema, 'params'), validate(updateBastSchema), ctrl.updateBast)
router.delete('/projects/:projectId/bast/:id', requirePermission('project:bast:update'), validate(projectNestedParamSchema, 'params'), ctrl.deleteBast)
router.get('/projects/:projectId/bast/:id/pdf', requirePermission('project:bast:export'), validate(projectNestedParamSchema, 'params'), ctrl.exportBastPdf)
router.patch('/projects/:projectId/bast/:id/sign', requirePermission('project:bast:approve'), validate(projectNestedParamSchema, 'params'), validate(signBastSchema), ctrl.signBast)

module.exports = router
