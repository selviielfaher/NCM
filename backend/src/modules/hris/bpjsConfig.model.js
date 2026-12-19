const mongoose = require('mongoose')

const bpjsConfigSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, default: 'default' },
    isEnabled: { type: Boolean, default: true },
    includeFixedAllowance: { type: Boolean, default: true },
    // BPJS Kesehatan
    healthEmployeePercent: { type: Number, default: 1, min: 0, max: 100 },
    healthEmployerPercent: { type: Number, default: 4, min: 0, max: 100 },
    healthSalaryCap: { type: Number, default: 12000000, min: 0 },
    // BPJS Ketenagakerjaan - JHT (Jaminan Hari Tua)
    jhtEmployeePercent: { type: Number, default: 2, min: 0, max: 100 },
    jhtEmployerPercent: { type: Number, default: 3.7, min: 0, max: 100 },
    // BPJS Ketenagakerjaan - JP (Jaminan Pensiun)
    jpEmployeePercent: { type: Number, default: 1, min: 0, max: 100 },
    jpEmployerPercent: { type: Number, default: 2, min: 0, max: 100 },
    jpSalaryCap: { type: Number, default: 11086300, min: 0 },
    // BPJS Ketenagakerjaan - JKK & JKM (Ditanggung Perusahaan)
    jkkPercent: { type: Number, default: 0.24, min: 0, max: 100 },
    jkmPercent: { type: Number, default: 0.3, min: 0, max: 100 },
    notes: { type: String, default: 'Tarif standar BPJS Kesehatan & BPJS Ketenagakerjaan Indonesia', trim: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true, collection: 'bpjs_configs' },
)

module.exports = mongoose.model('BpjsConfig', bpjsConfigSchema)
