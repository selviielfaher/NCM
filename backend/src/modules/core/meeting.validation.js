const Joi = require('joi')

const objectId = Joi.string().pattern(/^[0-9a-fA-F]{24}$/).messages({
  'string.pattern.base': 'Format ID tidak valid',
})

const idParamSchema = Joi.object({
  id: objectId.required(),
})

const CATEGORIES = ['internal', 'client', 'project', 'survey', 'other']
const STATUSES = ['scheduled', 'completed', 'cancelled']

const createMeetingSchema = Joi.object({
  title: Joi.string().trim().min(2).max(200).required().messages({
    'any.required': 'Judul meeting wajib diisi',
    'string.min': 'Judul meeting minimal 2 karakter',
  }),
  category: Joi.string().valid(...CATEGORIES).default('internal'),
  startAt: Joi.date().iso().required().messages({
    'any.required': 'Waktu mulai wajib diisi',
  }),
  endAt: Joi.date().iso().optional(),
  allDay: Joi.boolean().default(false),
  location: Joi.string().trim().max(250).allow('', null).default(''),
  meetingUrl: Joi.string().trim().max(500).allow('', null).default(''),
  description: Joi.string().trim().max(3000).allow('', null).default(''),
  participantIds: Joi.array().items(objectId).default([]),
  clientId: objectId.allow(null, '').optional(),
  leadId: objectId.allow(null, '').optional(),
  status: Joi.string().valid(...STATUSES).default('scheduled'),
})

const updateMeetingSchema = createMeetingSchema.fork(['title', 'startAt'], field => field.optional())

module.exports = {
  idParamSchema,
  createMeetingSchema,
  updateMeetingSchema,
}
