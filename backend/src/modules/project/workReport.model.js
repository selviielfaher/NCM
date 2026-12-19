const mongoose = require('mongoose')

const workReportSchema = new mongoose.Schema(
  {
    reportNumber: { type: String, required: true, unique: true, trim: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    taskId: { type: mongoose.Schema.Types.ObjectId, ref: 'Task', default: null },
    technicianId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    workType: { type: String, enum: ['onsite', 'remote'], default: 'onsite' },
    reportDate: { type: Date, required: true, default: Date.now },
    startTime: { type: String, default: '', trim: true },
    endTime: { type: String, default: '', trim: true },
    workSummary: { type: String, required: true, trim: true },
    issuesFound: { type: String, default: '' },
    nextAction: { type: String, default: '' },
    progressNotes: { type: String, default: '' },
    attachments: [{ type: String }],
    status: {
      type: String,
      enum: ['submitted', 'reviewed'],
      default: 'submitted',
      index: true,
    },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
    pmNotes: { type: String, default: '' },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    collection: 'work_reports',
  },
)

module.exports = mongoose.model('WorkReport', workReportSchema)
