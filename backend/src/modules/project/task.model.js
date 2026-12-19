const mongoose = require('mongoose')

const checklistSchema = new mongoose.Schema(
  {
    label: { type: String, required: true, trim: true },
    isDone: { type: Boolean, default: false },
  },
  { _id: true },
)

const taskSchema = new mongoose.Schema(
  {
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    milestoneId: { type: mongoose.Schema.Types.ObjectId, ref: 'Milestone', default: null },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    assigneeId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    executorType: { type: String, enum: ['internal', 'subcon'], default: 'internal', index: true },
    subconSupplierId: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier', default: null },
    subconSpkNumber: { type: String, default: '', trim: true },
    priority: { type: String, enum: ['low', 'medium', 'high', 'urgent'], default: 'medium' },
    status: {
      type: String,
      enum: ['todo', 'in_progress', 'review', 'done'],
      default: 'todo',
      index: true,
    },
    dueDate: { type: Date, default: null },
    checklists: [checklistSchema],
    attachments: [{ type: String }],
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    collection: 'tasks',
  },
)

module.exports = mongoose.model('Task', taskSchema)
