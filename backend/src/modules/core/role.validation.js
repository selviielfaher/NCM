const Joi = require('joi')

const objectIdPattern = /^[0-9a-fA-F]{24}$/

const idParamSchema = Joi.object({
  id: Joi.string().pattern(objectIdPattern).required().messages({
    'string.pattern.base': 'Format ID tidak valid',
  }),
})

const createRoleSchema = Joi.object({
  code: Joi.string()
    .trim()
    .lowercase()
    .pattern(/^[a-z0-9_]+$/)
    .min(2)
    .max(50)
    .required()
    .messages({
      'string.pattern.base': 'Kode role hanya boleh huruf kecil, angka, dan underscore (_)',
    }),
  name: Joi.string().trim().min(2).max(100).required(),
  description: Joi.string().trim().max(300).allow('', null).optional(),
  permissions: Joi.array().items(Joi.string().trim()).default([]),
})

const updateRoleSchema = Joi.object({
  name: Joi.string().trim().min(2).max(100).optional(),
  description: Joi.string().trim().max(300).allow('', null).optional(),
  permissions: Joi.array().items(Joi.string().trim()).optional(),
})

module.exports = {
  idParamSchema,
  createRoleSchema,
  updateRoleSchema,
}
