const asyncHandler = require('../../utils/asyncHandler')
const { sendSuccess } = require('../../utils/apiResponse')
const authService = require('./auth.service')

const getContext = req => ({
  ipAddress: req.ip || req.connection?.remoteAddress || '',
  userAgent: req.headers['user-agent'] || '',
})

const login = asyncHandler(async (req, res) => {
  const result = await authService.login(req.body, getContext(req))

  return sendSuccess(res, {
    message: 'Login berhasil',
    data: result,
  })
})

const refresh = asyncHandler(async (req, res) => {
  const result = await authService.refresh(req.body.refreshToken, getContext(req))

  return sendSuccess(res, {
    message: 'Token berhasil diperbarui',
    data: result,
  })
})

const logout = asyncHandler(async (req, res) => {
  await authService.logout(
    { userId: req.user.id, refreshToken: req.body?.refreshToken },
    getContext(req),
  )

  return sendSuccess(res, {
    message: 'Logout berhasil',
    data: null,
  })
})

const me = asyncHandler(async (req, res) => {
  const profile = await authService.getMe(req.user.id)

  return sendSuccess(res, {
    message: 'Profil pengguna berhasil diambil',
    data: profile,
  })
})

const updateMe = asyncHandler(async (req, res) => {
  const profile = await authService.updateMe(req.user.id, req.body, getContext(req))

  return sendSuccess(res, {
    message: 'Profil berhasil diperbarui',
    data: profile,
  })
})

const changePassword = asyncHandler(async (req, res) => {
  await authService.changePassword(req.user.id, req.body, getContext(req))

  return sendSuccess(res, {
    message: 'Password berhasil diubah',
    data: null,
  })
})

module.exports = {
  login,
  refresh,
  logout,
  me,
  updateMe,
  changePassword,
}
