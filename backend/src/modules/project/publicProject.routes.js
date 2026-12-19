const express = require('express')
const ctrl = require('./project.controller')

const router = express.Router()

// Public Client Progress Micro-site (tanpa login)
router.get('/projects/:shareToken', ctrl.getPublicProject)

module.exports = router
