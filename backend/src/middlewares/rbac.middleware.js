const ApiError = require('../utils/apiError')

const hasPermission = (userPermissions = [], requiredPermission) => {
  if (!requiredPermission)
    return true

  if (userPermissions.includes('*'))
    return true

  if (userPermissions.includes(requiredPermission))
    return true

  // Support module-level wildcard (e.g. 'crm:*') or resource-level wildcard (e.g. 'crm:lead:*')
  const parts = requiredPermission.split(':')
  if (parts.length >= 2 && userPermissions.includes(`${parts[0]}:*`))
    return true
  if (parts.length === 3 && userPermissions.includes(`${parts[0]}:${parts[1]}:*`))
    return true

  return false
}

const requirePermission = requiredPermission => (req, res, next) => {
  if (!req.user)
    return next(new ApiError(401, 'Autentikasi diperlukan'))

  const permissionsToCheck = Array.isArray(requiredPermission)
    ? requiredPermission
    : [requiredPermission]

  const isAllowed = permissionsToCheck.some(perm => hasPermission(req.user.permissions, perm))

  if (!isAllowed)
    return next(new ApiError(403, 'Anda tidak memiliki izin untuk mengakses fitur ini'))

  return next()
}

module.exports = {
  requirePermission,
  hasPermission,
}
