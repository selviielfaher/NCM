const Joi = require('joi')

const idParamSchema = Joi.object({
  id: Joi.string().pattern(/^[0-9a-fA-F]{24}$/).required().messages({
    'string.pattern.base': 'Format ID tidak valid',
  }),
})

const createItemSchema = Joi.object({
  sku: Joi.string().trim().uppercase().min(2).max(60).required(),
  name: Joi.string().trim().min(2).max(200).required(),
  category: Joi.string().trim().max(80).default('hardware'),
  brand: Joi.string().trim().max(100).allow('', null).default(''),
  model: Joi.string().trim().max(100).allow('', null).default(''),
  itemType: Joi.string().valid('serialized', 'consumable', 'service').default('serialized'),
  unit: Joi.string().trim().max(30).default('unit'),
  recommendedPrice: Joi.number().min(0).default(0),
  averageCost: Joi.number().min(0).optional(),
  defaultWarrantyMonths: Joi.number().min(0).default(12),
  minStock: Joi.number().min(0).default(0),
  description: Joi.string().trim().max(1000).allow('', null).default(''),
  isActive: Joi.boolean().default(true),
})

const updateItemSchema = createItemSchema.fork(['sku', 'name'], field => field.optional())

module.exports = {
  idParamSchema,
  createItemSchema,
  updateItemSchema,
}
