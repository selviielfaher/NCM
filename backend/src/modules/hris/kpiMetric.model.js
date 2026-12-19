const mongoose = require('mongoose')

const kpiMetricSchema = new mongoose.Schema(
  {
    period: { type: String, required: true, trim: true, index: true },
    scope: { type: String, enum: ['individual', 'department'], required: true, index: true },
    department: {
      type: String,
      enum: ['sales', 'project', 'engineering', 'warehouse', 'finance', 'hr', 'management'],
      required: true,
      index: true,
    },
    employeeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', default: null, index: true },
    title: { type: String, required: true, trim: true },
    unit: { type: String, default: '%', trim: true },
    targetValue: { type: Number, required: true, min: 0 },
    actualValue: { type: Number, default: 0, min: 0 },
    weightPercent: { type: Number, required: true, min: 0, max: 100 },
    achievementPercent: { type: Number, default: 0, min: 0 },
    weightedScore: { type: Number, default: 0, min: 0 },
    dataSource: {
      type: String,
      enum: ['manual', 'crm_sales', 'project_completion', 'inventory_ops', 'finance_collection'],
      default: 'manual',
    },
    notes: { type: String, default: '' },
    evaluatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'kpi_metrics' },
)

module.exports = mongoose.model('KpiMetric', kpiMetricSchema)
