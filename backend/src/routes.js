const express = require('express')
const authRoutes = require('./modules/auth/auth.routes')
const coreRoutes = require('./modules/core/core.routes')
const crmRoutes = require('./modules/crm/crm.routes')
const projectRoutes = require('./modules/project/project.routes')
const publicProjectRoutes = require('./modules/project/publicProject.routes')
const inventoryRoutes = require('./modules/inventory/inventory.routes')
const financeRoutes = require('./modules/finance/finance.routes')
const hrisRoutes = require('./modules/hris/hris.routes')
const { sendSuccess } = require('./utils/apiResponse')

const router = express.Router()

router.get('/health', (req, res) => {
  return sendSuccess(res, {
    message: 'NCM API berjalan normal',
    data: {
      status: 'ok',
      timestamp: new Date().toISOString(),
    },
  })
})

router.use('/auth', authRoutes)
router.use('/core', coreRoutes)
router.use('/crm', crmRoutes)
router.use('/project', projectRoutes)
router.use('/public', publicProjectRoutes)
router.use('/inventory', inventoryRoutes)
router.use('/finance', financeRoutes)
router.use('/hris', hrisRoutes)

module.exports = router
