const mongoose = require('mongoose');

const auditLogSchema = new mongoose.Schema(
  {
    action: {
      type: String,
      required: true,
      enum: [
        'BULK_STUDENT_IMPORT',
        'HR_MAGIC_LINK_MINTED',
        'HR_MAGIC_LINK_SHORTLIST',
        'CANDIDATE_STATUS_UPDATED',
        'NAAC_AUDIT_SEALED',
        'OFFER_CERTIFICATE_ISSUED',
        'OFFER_CERTIFICATE_REVOKED',
      ],
      index: true,
    },
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    actorRole: {
      type: String,
      default: 'system',
    },
    actorLabel: {
      type: String,
      default: 'System',
    },
    resourceType: {
      type: String,
      required: true,
    },
    resourceId: {
      type: String,
      default: '',
      index: true,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    requestId: {
      type: String,
      default: '',
    },
    ipAddress: {
      type: String,
      default: '',
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

module.exports = mongoose.model('AuditLog', auditLogSchema);
