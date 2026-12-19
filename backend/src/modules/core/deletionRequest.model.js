const mongoose = require('mongoose')

const deletionRequestSchema = new mongoose.Schema(
  {
    requestNumber: { type: String, required: true, unique: true, trim: true },
    module: {
      type: String,
      enum: ['core', 'crm', 'project', 'inventory', 'finance', 'hris'],
      required: true,
      index: true,
    },
    entityType: {
      type: String,
      enum: [
        'Client',
        'Lead',
        'MarketingMaterial',
        'Project',
        'ProjectBoq',
        'Milestone',
        'Task',
        'WorkReport',
        'Item',
        'KpiMetric',
      ],
      required: true,
      index: true,
    },
    entityId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
    entityLabel: { type: String, required: true, trim: true },
    reason: { type: String, required: true, trim: true },
    requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'pending',
      index: true,
    },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
    reviewNote: { type: String, default: '', trim: true },
  },
  { timestamps: true, collection: 'deletion_requests' },
)

module.exports = mongoose.model('DeletionRequest', deletionRequestSchema)
