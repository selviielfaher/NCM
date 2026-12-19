const mongoose = require('mongoose')

const projectSchema = new mongoose.Schema(
  {
    projectNumber: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true },
    projectType: {
      type: String,
      enum: ['installation', 'maintenance', 'upgrade', 'internal'],
      default: 'installation',
    },
    clientId: { type: mongoose.Schema.Types.ObjectId, ref: 'Client', required: true, index: true },
    leadId: { type: mongoose.Schema.Types.ObjectId, ref: 'Lead', default: null },
    quotationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Quotation', default: null },
    clientPoNumber: { type: String, default: '', trim: true },
    clientPoUrl: { type: String, default: null },
    siteAddress: { type: String, default: '' },
    contractValue: { type: Number, default: 0, min: 0 },
    costBudget: {
      material: { type: Number, default: 0, min: 0 },
      subcon: { type: Number, default: 0, min: 0 },
      cashAdvance: { type: Number, default: 0, min: 0 },
      expense: { type: Number, default: 0, min: 0 },
      notes: { type: String, default: '', trim: true },
      status: {
        type: String,
        enum: ['draft', 'pending_approval', 'approved', 'rejected'],
        default: 'draft',
      },
      submittedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      submittedAt: { type: Date, default: null },
      reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      reviewedAt: { type: Date, default: null },
      reviewNote: { type: String, default: '', trim: true },
    },
    status: {
      type: String,
      enum: ['planning', 'in_progress', 'on_hold', 'completed', 'cancelled'],
      default: 'planning',
      index: true,
    },
    progressPercent: { type: Number, default: 0, min: 0, max: 100 },
    startDate: { type: Date, default: null },
    targetEndDate: { type: Date, default: null },
    actualEndDate: { type: Date, default: null },
    warrantyEndDate: { type: Date, default: null },
    pmId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    teamMemberIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true }],
    publicShare: {
      isEnabled: { type: Boolean, default: false },
      shareToken: { type: String, unique: true, sparse: true, index: true },
      expiresAt: { type: Date, default: null },
    },
    notes: { type: String, default: '' },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    collection: 'projects',
  },
)

module.exports = mongoose.model('Project', projectSchema)
