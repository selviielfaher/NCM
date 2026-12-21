const mongoose = require('mongoose')

const bastDocumentSchema = new mongoose.Schema(
  {
    bastNumber: { type: String, required: true, unique: true, trim: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    isFinal: { type: Boolean, default: true },
    handoverDate: { type: Date, default: Date.now },
    clientRepresentativeName: { type: String, required: true, trim: true },
    clientRepresentativeRole: { type: String, default: '', trim: true },
    summary: { type: String, default: '' },
    punchListNotes: { type: String, default: '' },
    warrantyMonths: { type: Number, default: 12, min: 0 },
    status: {
      type: String,
      enum: ['draft', 'submitted', 'signed'],
      default: 'draft',
      index: true,
    },
    signedFileUrl: { type: String, default: null },
    signedAt: { type: Date, default: null },
    supportingDocs: [{
      docType: {
        type: String,
        enum: ['spk_po', 'delivery_order', 'test_commissioning', 'photo_evidence', 'other'],
        default: 'other',
      },
      title: { type: String, required: true, trim: true },
      fileUrl: { type: String, required: true, trim: true },
      uploadedAt: { type: Date, default: Date.now },
    }],
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    collection: 'bast_documents',
  },
)

module.exports = mongoose.model('BastDocument', bastDocumentSchema)
