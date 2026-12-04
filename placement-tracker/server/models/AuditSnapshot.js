const mongoose = require('mongoose');

const branchAuditSchema = new mongoose.Schema(
  {
    branch: { type: String, required: true },
    total: { type: Number, default: 0 },
    placed: { type: Number, default: 0 },
    rate: { type: Number, default: 0 },
    avgPackage: { type: Number, default: 0 },
    medianPackage: { type: Number, default: 0 },
    maxPackage: { type: Number, default: 0 },
  },
  { _id: false }
);

const auditSnapshotSchema = new mongoose.Schema(
  {
    auditId: { type: String, required: true, unique: true, index: true },
    reportRef: { type: String, required: true },
    batch: { type: String, default: 'All Batches' },
    branch: { type: String, default: 'All' },
    metrics: {
      totalStudents: { type: Number, default: 0 },
      placedStudents: { type: Number, default: 0 },
      unplacedStudents: { type: Number, default: 0 },
      placementRate: { type: Number, default: 0 },
      avgPackage: { type: Number, default: 0 },
      medianPackage: { type: Number, default: 0 },
      medianMethod: { type: String, default: 'empty' },
      cohortSize: { type: Number, default: 0 },
      middleValues: [{ type: Number }],
      maxPackage: { type: Number, default: 0 },
      minPackage: { type: Number, default: 0 },
      totalOffers: { type: Number, default: 0 },
      totalCompanies: { type: Number, default: 0 },
      brackets: {
        under5L: { type: Number, default: 0 },
        between5And10L: { type: Number, default: 0 },
        between10And20L: { type: Number, default: 0 },
        above20L: { type: Number, default: 0 },
      },
      branchBreakdown: [branchAuditSchema],
    },
    checksumSha256: { type: String, required: true },
    hmacSignature: { type: String, required: true },
    algorithm: { type: String, default: 'SHA-256 + HMAC-SHA256' },
    canonicalTimestamp: { type: String, required: true },
    generatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('AuditSnapshot', auditSnapshotSchema);
