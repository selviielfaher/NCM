const express = require('express')
const clientController = require('./client.controller')
const leadController = require('./lead.controller')
const quotationController = require('./quotation.controller')
const marketingMaterialController = require('./marketingMaterial.controller')
const {
  idParamSchema,
  createClientSchema,
  updateClientSchema,
  createLeadSchema,
  updateLeadSchema,
  updateLeadStageSchema,
  addLeadActivitySchema,
  createQuotationSchema,
  updateQuotationSchema,
  approvalNoteSchema,
  rejectQuotationSchema,
  reviseQuotationSchema,
  updateQuotationStatusSchema,
  createMarketingMaterialSchema,
  updateMarketingMaterialSchema,
} = require('./crm.validation')
const validate = require('../../middlewares/validate.middleware')
const { verifyToken } = require('../../middlewares/auth.middleware')
const { requirePermission } = require('../../middlewares/rbac.middleware')

const router = express.Router()

router.use(verifyToken)

// Clients
router.get('/clients', requirePermission('crm:client:read'), clientController.list)
router.get('/clients/:id', requirePermission('crm:client:read'), validate(idParamSchema, 'params'), clientController.getById)
router.post('/clients', requirePermission('crm:client:create'), validate(createClientSchema), clientController.create)
router.put('/clients/:id', requirePermission('crm:client:update'), validate(idParamSchema, 'params'), validate(updateClientSchema), clientController.update)
router.delete('/clients/:id', requirePermission('crm:client:delete'), validate(idParamSchema, 'params'), clientController.remove)

// Leads
router.get('/leads', requirePermission('crm:lead:read'), leadController.list)
router.get('/leads/:id', requirePermission('crm:lead:read'), validate(idParamSchema, 'params'), leadController.getById)
router.post('/leads', requirePermission('crm:lead:create'), validate(createLeadSchema), leadController.create)
router.put('/leads/:id', requirePermission('crm:lead:update'), validate(idParamSchema, 'params'), validate(updateLeadSchema), leadController.update)
router.patch('/leads/:id/stage', requirePermission('crm:lead:update'), validate(idParamSchema, 'params'), validate(updateLeadStageSchema), leadController.updateStage)
router.post('/leads/:id/activities', requirePermission('crm:lead:update'), validate(idParamSchema, 'params'), validate(addLeadActivitySchema), leadController.addActivity)
router.post('/leads/:id/convert-to-project', requirePermission('crm:lead:convert'), validate(idParamSchema, 'params'), leadController.convertToProject)
router.delete('/leads/:id', requirePermission('crm:lead:delete'), validate(idParamSchema, 'params'), leadController.remove)

// Quotations
router.get('/quotations', requirePermission('crm:quotation:read'), quotationController.list)
router.get('/quotations/:id', requirePermission('crm:quotation:read'), validate(idParamSchema, 'params'), quotationController.getById)
router.post('/quotations', requirePermission('crm:quotation:create'), validate(createQuotationSchema), quotationController.create)
router.put('/quotations/:id', requirePermission('crm:quotation:update'), validate(idParamSchema, 'params'), validate(updateQuotationSchema), quotationController.update)
router.post('/quotations/:id/submit', requirePermission('crm:quotation:update'), validate(idParamSchema, 'params'), quotationController.submit)
router.post('/quotations/:id/approve', requirePermission('crm:quotation:approve'), validate(idParamSchema, 'params'), validate(approvalNoteSchema), quotationController.approve)
router.post('/quotations/:id/reject', requirePermission('crm:quotation:approve'), validate(idParamSchema, 'params'), validate(rejectQuotationSchema), quotationController.reject)
router.post('/quotations/:id/revise', requirePermission('crm:quotation:create'), validate(idParamSchema, 'params'), validate(reviseQuotationSchema), quotationController.revise)
router.patch('/quotations/:id/status', requirePermission('crm:quotation:update'), validate(idParamSchema, 'params'), validate(updateQuotationStatusSchema), quotationController.updateStatus)
router.get('/quotations/:id/pdf', requirePermission('crm:quotation:export'), validate(idParamSchema, 'params'), quotationController.exportPdf)

// Marketing Tools Library
router.get('/marketing-materials', requirePermission('crm:marketing_tool:read'), marketingMaterialController.list)
router.post('/marketing-materials', requirePermission('crm:marketing_tool:create'), validate(createMarketingMaterialSchema), marketingMaterialController.create)
router.put('/marketing-materials/:id', requirePermission('crm:marketing_tool:update'), validate(idParamSchema, 'params'), validate(updateMarketingMaterialSchema), marketingMaterialController.update)
router.get('/marketing-materials/:id/download', requirePermission('crm:marketing_tool:read'), validate(idParamSchema, 'params'), marketingMaterialController.download)
router.delete('/marketing-materials/:id', requirePermission('crm:marketing_tool:delete'), validate(idParamSchema, 'params'), marketingMaterialController.remove)

module.exports = router
