const express = require('express')
const authController = require('./auth.controller')
const {
  loginSchema,
  refreshSchema,
  logoutSchema,
  updateMeSchema,
  changePasswordSchema,
} = require('./auth.validation')
const validate = require('../../middlewares/validate.middleware')
const { verifyToken } = require('../../middlewares/auth.middleware')
const { loginRateLimiter } = require('../../middlewares/security.middleware')

const router = express.Router()

router.post('/login', loginRateLimiter, validate(loginSchema), authController.login)
router.post('/refresh', validate(refreshSchema), authController.refresh)
router.post('/logout', verifyToken, validate(logoutSchema), authController.logout)
router.get('/me', verifyToken, authController.me)
router.put('/me', verifyToken, validate(updateMeSchema), authController.updateMe)
router.patch('/change-password', verifyToken, validate(changePasswordSchema), authController.changePassword)

module.exports = router
