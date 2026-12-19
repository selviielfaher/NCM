const crypto = require('crypto')
const bcrypt = require('bcryptjs')
const jwt = require('jsonwebtoken')
const env = require('../../config/env')
const ApiError = require('../../utils/apiError')
const User = require('../core/user.model')
const Employee = require('../hris/employee.model')
const RefreshToken = require('./refreshToken.model')
const auditLogService = require('../core/auditLog.service')
const { flattenPermissions } = require('../../middlewares/auth.middleware')

const SALT_ROUNDS = 10

const hashToken = token => crypto.createHash('sha256').update(token).digest('hex')

const signAccessToken = user => jwt.sign(
  {
    sub: user._id.toString(),
    email: user.email,
  },
  env.jwtSecret,
  { expiresIn: env.jwtAccessExpiresIn },
)

const signRefreshToken = user => jwt.sign(
  {
    sub: user._id.toString(),
    jti: crypto.randomBytes(16).toString('hex'),
  },
  env.jwtRefreshSecret,
  { expiresIn: env.jwtRefreshExpiresIn },
)

const formatUserProfile = (userDoc, employeeDoc = null) => {
  const roles = (userDoc.roles || [])
    .filter(r => r && !r.isDeleted)
    .map(r => ({
      id: r._id.toString(),
      code: r.code,
      name: r.name,
    }))

  const permissions = flattenPermissions(userDoc.roles)

  const profile = {
    id: userDoc._id.toString(),
    name: userDoc.name,
    email: userDoc.email,
    phone: userDoc.phone || '',
    avatarUrl: userDoc.avatarUrl || null,
    employeeId: userDoc.employeeId ? userDoc.employeeId.toString() : (employeeDoc?._id ? employeeDoc._id.toString() : null),
    isActive: userDoc.isActive,
    lastLoginAt: userDoc.lastLoginAt,
    createdAt: userDoc.createdAt,
    roles,
    permissions,
  }

  if (employeeDoc) {
    profile.employee = {
      id: employeeDoc._id.toString(),
      employeeNumber: employeeDoc.employeeNumber,
      fullName: employeeDoc.fullName,
      department: employeeDoc.department,
      position: employeeDoc.position,
      employmentType: employeeDoc.employmentType,
      joinDate: employeeDoc.joinDate,
      status: employeeDoc.status,
      leaveBalance: employeeDoc.leaveBalance,
      bankName: employeeDoc.bankName || '',
      bankAccountNumber: employeeDoc.bankAccountNumber || '',
      bankAccountHolder: employeeDoc.bankAccountHolder || '',
      npwp: employeeDoc.npwp || '',
      ptkpStatus: employeeDoc.ptkpStatus || '',
      bpjsHealthNumber: employeeDoc.bpjsHealthNumber || '',
      bpjsEmploymentNumber: employeeDoc.bpjsEmploymentNumber || '',
    }
  } else {
    profile.employee = null
  }

  return profile
}

const issueTokenPair = async (user, context = {}) => {
  const accessToken = signAccessToken(user)
  const refreshToken = signRefreshToken(user)
  const tokenHash = hashToken(refreshToken)

  await RefreshToken.create({
    userId: user._id,
    tokenHash,
    userAgent: context.userAgent || '',
    ipAddress: context.ipAddress || '',
    expiresAt: new Date(Date.now() + env.jwtRefreshExpiresMs),
  })

  return { accessToken, refreshToken }
}

const login = async ({ email, password }, context = {}) => {
  const user = await User.findOne({ email: email.toLowerCase(), isDeleted: false })
    .select('+passwordHash')
    .populate({
      path: 'roles',
      match: { isDeleted: false },
      select: 'code name permissions isSystem isDeleted',
    })

  if (!user)
    throw new ApiError(401, 'Email atau password salah')

  if (!user.isActive) {
    await RefreshToken.updateMany(
      { userId: user._id, revokedAt: null },
      { $set: { revokedAt: new Date() } },
    )
    throw new ApiError(403, 'Akun Anda sedang dinonaktifkan. Hubungi administrator.')
  }

  const isMatch = await bcrypt.compare(password, user.passwordHash)
  if (!isMatch)
    throw new ApiError(401, 'Email atau password salah')

  user.lastLoginAt = new Date()
  await user.save()

  const { accessToken, refreshToken } = await issueTokenPair(user, context)
  const profile = formatUserProfile(user)

  await auditLogService.record({
    userId: user._id,
    action: 'LOGIN',
    module: 'auth',
    entityType: 'User',
    entityId: user._id,
    ipAddress: context.ipAddress || '',
    userAgent: context.userAgent || '',
  })

  return {
    accessToken,
    refreshToken,
    user: profile,
    permissions: profile.permissions,
  }
}

const refresh = async (refreshTokenRaw, context = {}) => {
  let decoded
  try {
    decoded = jwt.verify(refreshTokenRaw, env.jwtRefreshSecret)
  } catch (err) {
    throw new ApiError(401, 'Refresh token tidak valid atau sudah kedaluwarsa')
  }

  const tokenHash = hashToken(refreshTokenRaw)
  const storedToken = await RefreshToken.findOne({ tokenHash })

  if (!storedToken || storedToken.revokedAt || storedToken.expiresAt < new Date())
    throw new ApiError(401, 'Sesi refresh token sudah tidak aktif, silakan login kembali')

  const user = await User.findOne({ _id: decoded.sub, isDeleted: false }).populate({
    path: 'roles',
    match: { isDeleted: false },
    select: 'code name permissions isSystem isDeleted',
  })

  if (!user || !user.isActive) {
    storedToken.revokedAt = new Date()
    await storedToken.save()
    throw new ApiError(403, 'Akun tidak aktif atau tidak ditemukan')
  }

  // Rotasi token: revoke token lama dan terbitkan pasangan baru
  storedToken.revokedAt = new Date()
  await storedToken.save()

  const { accessToken, refreshToken } = await issueTokenPair(user, context)
  const profile = formatUserProfile(user)

  return {
    accessToken,
    refreshToken,
    user: profile,
    permissions: profile.permissions,
  }
}

const logout = async ({ userId, refreshToken }, context = {}) => {
  if (refreshToken) {
    const tokenHash = hashToken(refreshToken)
    await RefreshToken.updateOne(
      { tokenHash, userId, revokedAt: null },
      { $set: { revokedAt: new Date() } },
    )
  }

  await auditLogService.record({
    userId,
    action: 'LOGOUT',
    module: 'auth',
    entityType: 'User',
    entityId: userId,
    ipAddress: context.ipAddress || '',
    userAgent: context.userAgent || '',
  })

  return { loggedOut: true }
}

const getMe = async userId => {
  const user = await User.findOne({ _id: userId, isDeleted: false }).populate({
    path: 'roles',
    match: { isDeleted: false },
    select: 'code name permissions isSystem isDeleted',
  })

  if (!user)
    throw new ApiError(404, 'Profil pengguna tidak ditemukan')

  const employee = await Employee.findOne({ userId: user._id, isDeleted: false })
    .select('employeeNumber fullName department position employmentType joinDate status leaveBalance bankName bankAccountNumber bankAccountHolder npwp ptkpStatus bpjsHealthNumber bpjsEmploymentNumber')
    .lean()

  return formatUserProfile(user, employee)
}

const updateMe = async (userId, payload, context = {}) => {
  const user = await User.findOne({ _id: userId, isDeleted: false })
  if (!user)
    throw new ApiError(404, 'Pengguna tidak ditemukan')

  const before = { name: user.name, phone: user.phone, avatarUrl: user.avatarUrl }

  if (payload.name !== undefined)
    user.name = payload.name
  if (payload.phone !== undefined)
    user.phone = payload.phone || ''
  if (payload.avatarUrl !== undefined)
    user.avatarUrl = payload.avatarUrl || null

  await user.save()

  await auditLogService.record({
    userId,
    action: 'UPDATE',
    module: 'auth',
    entityType: 'User',
    entityId: user._id,
    before,
    after: { name: user.name, phone: user.phone, avatarUrl: user.avatarUrl },
    ipAddress: context.ipAddress || '',
    userAgent: context.userAgent || '',
  })

  return getMe(userId)
}

const changePassword = async (userId, { currentPassword, newPassword }, context = {}) => {
  const user = await User.findOne({ _id: userId, isDeleted: false }).select('+passwordHash')
  if (!user)
    throw new ApiError(404, 'Pengguna tidak ditemukan')

  const isMatch = await bcrypt.compare(currentPassword, user.passwordHash)
  if (!isMatch)
    throw new ApiError(400, 'Password saat ini tidak sesuai')

  user.passwordHash = await bcrypt.hash(newPassword, SALT_ROUNDS)
  await user.save()

  await auditLogService.record({
    userId,
    action: 'UPDATE',
    module: 'auth',
    entityType: 'User',
    entityId: user._id,
    after: { passwordChanged: true },
    ipAddress: context.ipAddress || '',
    userAgent: context.userAgent || '',
  })

  return { changed: true }
}

module.exports = {
  login,
  refresh,
  logout,
  getMe,
  updateMe,
  changePassword,
  SALT_ROUNDS,
}
