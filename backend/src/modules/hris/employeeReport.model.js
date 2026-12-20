const mongoose = require('mongoose')

const employeeReportSchema = new mongoose.Schema(
  {
    reportNumber: { type: String, required: true, unique: true, trim: true },
    employeeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    department: {
      type: String,
      enum: ['sales', 'project', 'engineering', 'warehouse', 'finance', 'hr', 'management'],
      required: true,
      index: true,
    },
    reportType: {
      type: String,
      enum: ['daily', 'weekly', 'monthly'],
      required: true,
      index: true,
    },
    periodStart: { type: Date, required: true },
    periodEnd: { type: Date, required: true },
    achievements: { type: String, required: true, trim: true },
    tasksCompleted: [{ type: String, trim: true }],
    blockers: { type: String, default: '' },
    nextPlan: { type: String, default: '' },
    attachments: [{ type: String }],
    systemSnapshot: { type: mongoose.Schema.Types.Mixed, default: null },
    status: {
      type: String,
      enum: ['draft', 'submitted', 'reviewed'],
      default: 'submitted',
      index: true,
    },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
    rating: { type: Number, min: 1, max: 5, default: null },
    reviewNote: { type: String, default: '' },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'employee_reports' },
)

module.exports = mongoose.model('EmployeeReport', employeeReportSchema)
