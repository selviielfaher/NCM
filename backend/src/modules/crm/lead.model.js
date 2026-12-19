const mongoose = require('mongoose')

const activitySchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ['call', 'meeting', 'email', 'site_survey', 'note'],
      required: true,
    },
    description: { type: String, required: true, trim: true },
    activityDate: { type: Date, default: Date.now },
    attachments: [{ type: String }],
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { _id: true, timestamps: true },
)

const leadSchema = new mongoose.Schema(
  {
    leadNumber: { type: String, required: true, unique: true, trim: true },
    title: { type: String, required: true, trim: true },
    clientId: { type: mongoose.Schema.Types.ObjectId, ref: 'Client', required: true, index: true },
    stage: {
      type: String,
      enum: ['new', 'contacted', 'site_survey', 'proposal_sent', 'negotiation', 'won', 'lost'],
      default: 'new',
      index: true,
    },
    source: {
      type: String,
      enum: ['referral', 'website', 'tender', 'repeat_order', 'cold_call', 'other'],
      default: 'other',
    },
    estimatedValue: { type: Number, default: 0, min: 0 },
    expectedCloseDate: { type: Date, default: null },
    nextFollowUpDate: { type: Date, default: null, index: true },
    lostReason: { type: String, default: '' },
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    activities: [activitySchema],
    convertedProjectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', default: null },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    collection: 'leads',
  },
)

module.exports = mongoose.model('Lead', leadSchema)
