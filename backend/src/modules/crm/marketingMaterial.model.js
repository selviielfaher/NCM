const mongoose = require('mongoose')

const marketingMaterialSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: ['brochure', 'datasheet', 'company_profile', 'presentation', 'proposal_template', 'video_link', 'other'],
      default: 'brochure',
      index: true,
    },
    description: { type: String, default: '' },
    version: { type: String, default: 'v1.0', trim: true },
    fileUrl: { type: String, required: true, trim: true },
    fileName: { type: String, default: '', trim: true },
    fileSizeBytes: { type: Number, default: 0, min: 0 },
    mimeType: { type: String, default: '' },
    tags: [{ type: String, trim: true }],
    isActive: { type: Boolean, default: true, index: true },
    downloadCount: { type: Number, default: 0, min: 0 },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    collection: 'marketing_materials',
  },
)

module.exports = mongoose.model('MarketingMaterial', marketingMaterialSchema)
