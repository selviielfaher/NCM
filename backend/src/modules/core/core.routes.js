const express = require('express')
const userController = require('./user.controller')
const roleController = require('./role.controller')
const auditLogController = require('./auditLog.controller')
const uploadController = require('./upload.controller')
const uploadService = require('./upload.service')
const dashboardController = require('./dashboard.controller')
const deletionRequestController = require('./deletionRequest.controller')
const meetingController = require('./meeting.controller')
const {
  idParamSchema: meetingIdParamSchema,
  createMeetingSchema,
  updateMeetingSchema,
} = require('./meeting.validation')
const {
  idParamSchema: userIdParamSchema,
  createUserSchema,
  updateUserSchema,
} = require('./user.validation')
const {
  idParamSchema: roleIdParamSchema,
  createRoleSchema,
  updateRoleSchema,
} = require('./role.validation')
const validate = require('../../middlewares/validate.middleware')
const { verifyToken } = require('../../middlewares/auth.middleware')
const { requirePermission } = require('../../middlewares/rbac.middleware')

const router = express.Router()

// Semua route core membutuhkan autentikasi
router.use(verifyToken)

// Users
router.get('/users', requirePermission('core:user:read'), userController.list)
router.get('/users/:id', requirePermission('core:user:read'), validate(userIdParamSchema, 'params'), userController.getById)
router.post('/users', requirePermission('core:user:create'), validate(createUserSchema), userController.create)
router.put('/users/:id', requirePermission('core:user:update'), validate(userIdParamSchema, 'params'), validate(updateUserSchema), userController.update)
router.delete('/users/:id', requirePermission('core:user:delete'), validate(userIdParamSchema, 'params'), userController.remove)

// Roles
router.get('/roles', requirePermission('core:role:read'), roleController.list)
router.post('/roles', requirePermission('core:role:create'), validate(createRoleSchema), roleController.create)
router.put('/roles/:id', requirePermission('core:role:update'), validate(roleIdParamSchema, 'params'), validate(updateRoleSchema), roleController.update)
router.delete('/roles/:id', requirePermission('core:role:delete'), validate(roleIdParamSchema, 'params'), roleController.remove)

// Audit Logs
router.get('/audit-logs', requirePermission('core:audit:read'), auditLogController.list)

// Upload File
router.post('/upload', uploadService.uploadSingleMiddleware, uploadController.uploadSingle)

// Dashboards
router.get('/dashboard/executive', requirePermission('core:dashboard:executive'), dashboardController.getExecutive)
router.get('/dashboard/personal', dashboardController.getPersonal)

// Delete Requests (ERP Approval Workflow)
router.get('/delete-requests', requirePermission('core:delete_request:read'), deletionRequestController.list)
router.post('/delete-requests', requirePermission('core:delete_request:create'), validate(deletionRequestController.createDeleteRequestSchema), deletionRequestController.create)
router.post('/delete-requests/:id/approve', requirePermission('core:delete_request:approve'), validate(deletionRequestController.idParamSchema, 'params'), validate(deletionRequestController.reviewDeleteRequestSchema), deletionRequestController.approve)
router.post('/delete-requests/:id/reject', requirePermission('core:delete_request:approve'), validate(deletionRequestController.idParamSchema, 'params'), validate(deletionRequestController.reviewDeleteRequestSchema), deletionRequestController.reject)

// Meetings & Company Calendar
router.get('/meetings/participants', meetingController.participants)
router.get('/meetings', meetingController.list)
router.post('/meetings', validate(createMeetingSchema), meetingController.create)
router.put('/meetings/:id', validate(meetingIdParamSchema, 'params'), validate(updateMeetingSchema), meetingController.update)
router.delete('/meetings/:id', validate(meetingIdParamSchema, 'params'), meetingController.remove)

module.exports = router
