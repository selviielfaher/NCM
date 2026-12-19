const Joi = require('joi')

const objectIdPattern = /^[0-9a-fA-F]{24}$/

const idParamSchema = Joi.object({
  id: Joi.string().pattern(objectIdPattern).required().messages({
    'string.pattern.base': 'Format ID tidak valid',
  }),
})

const createUserSchema = Joi.object({
  name: Joi.string().trim().min(2).max(120).required(),
  email: Joi.string().email().trim().lowercase().required(),
  password: Joi.string().min(6).max(128).required(),
  phone: Joi.string().trim().max(30).allow('', null).optional(),
  avatarUrl: Joi.string().trim().max(500).allow('', null).optional(),
  roles: Joi.array().items(Joi.string().pattern(objectIdPattern)).min(1).required(),
  isActive: Joi.boolean().optional(),
})

const updateUserSchema = Joi.object({
  name: Joi.string().trim().min(2).max(120).optional(),
  email: Joi.string().email().trim().lowercase().optional(),
  password: Joi.string().min(6).max(128).allow('', null).optional(),
  phone: Joi.string().trim().max(30).allow('', null).optional(),
  avatarUrl: Joi.string().trim().max(500).allow('', null).optional(),
  roles: Joi.array().items(Joi.string().pattern(objectIdPattern)).min(1).optional(),
  isActive: Joi.boolean().optional(),
})

module.exports = {
  idParamSchema,
  createUserSchema,
  updateUserSchema,
}
