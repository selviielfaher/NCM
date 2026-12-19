const Joi = require('joi')

const loginSchema = Joi.object({
  email: Joi.string().email().trim().lowercase().required().messages({
    'string.email': 'Format email tidak valid',
    'any.required': 'Email wajib diisi',
  }),
  password: Joi.string().min(1).required().messages({
    'any.required': 'Password wajib diisi',
  }),
})

const refreshSchema = Joi.object({
  refreshToken: Joi.string().trim().required().messages({
    'any.required': 'Refresh token wajib diisi',
  }),
})

const logoutSchema = Joi.object({
  refreshToken: Joi.string().trim().allow('', null),
})

const updateMeSchema = Joi.object({
  name: Joi.string().trim().min(2).max(120).optional(),
  phone: Joi.string().trim().max(30).allow('', null).optional(),
  avatarUrl: Joi.string().trim().max(500).allow('', null).optional(),
})

const changePasswordSchema = Joi.object({
  currentPassword: Joi.string().min(1).required().messages({
    'any.required': 'Password saat ini wajib diisi',
  }),
  newPassword: Joi.string().min(6).max(128).required().messages({
    'string.min': 'Password baru minimal 6 karakter',
    'any.required': 'Password baru wajib diisi',
  }),
})

module.exports = {
  loginSchema,
  refreshSchema,
  logoutSchema,
  updateMeSchema,
  changePasswordSchema,
}
