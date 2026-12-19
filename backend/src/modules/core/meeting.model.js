const mongoose = require('mongoose')

const meetingSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: ['internal', 'client', 'project', 'survey', 'other'],
      default: 'internal',
      index: true,
    },
    startAt: { type: Date, required: true, index: true },
    endAt: { type: Date, required: true },
    allDay: { type: Boolean, default: false },
    location: { type: String, default: '', trim: true },
    meetingUrl: { type: String, default: '', trim: true },
    description: { type: String, default: '' },
    organizerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    participantIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    clientId: { type: mongoose.Schema.Types.ObjectId, ref: 'Client', default: null },
    leadId: { type: mongoose.Schema.Types.ObjectId, ref: 'Lead', default: null },
    status: {
      type: String,
      enum: ['scheduled', 'completed', 'cancelled'],
      default: 'scheduled',
      index: true,
    },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    collection: 'meetings',
  },
)

module.exports = mongoose.model('Meeting', meetingSchema)
