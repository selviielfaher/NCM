const mongoose = require('mongoose')

const milestoneSchema = new mongoose.Schema(
  {
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    dueDate: { type: Date, default: null },
    weightPercent: { type: Number, default: 0, min: 0, max: 100 },
    isBillable: { type: Boolean, default: false },
    billingPercent: { type: Number, default: 0, min: 0, max: 100 },
    billingAmount: { type: Number, default: 0, min: 0 },
    status: {
      type: String,
      enum: ['pending', 'in_progress', 'completed'],
      default: 'pending',
      index: true,
    },
    completedAt: { type: Date, default: null },
    invoiceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Invoice', default: null },
    sortOrder: { type: Number, default: 0 },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    collection: 'milestones',
  },
)

module.exports = mongoose.model('Milestone', milestoneSchema)
