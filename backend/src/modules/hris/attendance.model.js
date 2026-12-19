const mongoose = require('mongoose')

const punchSchema = new mongoose.Schema(
  {
    time: { type: Date, default: null },
    lat: { type: Number, default: null },
    lng: { type: Number, default: null },
    accuracyMeters: { type: Number, default: null },
    photoUrl: { type: String, default: null },
  },
  { _id: false },
)

const attendanceSchema = new mongoose.Schema(
  {
    employeeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    attendanceDate: { type: Date, required: true, index: true },
    workType: {
      type: String,
      enum: ['office', 'onsite_project', 'remote'],
      default: 'remote',
    },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', default: null },
    clockIn: { type: punchSchema, default: () => ({}) },
    clockOut: { type: punchSchema, default: () => ({}) },
    status: {
      type: String,
      enum: ['present', 'absent', 'leave', 'holiday'],
      default: 'present',
    },
    overtimeMinutes: { type: Number, default: 0, min: 0 },
    notes: { type: String, default: '' },
  },
  { timestamps: true, collection: 'attendances' },
)

attendanceSchema.index({ employeeId: 1, attendanceDate: 1 }, { unique: true })

module.exports = mongoose.model('Attendance', attendanceSchema)
