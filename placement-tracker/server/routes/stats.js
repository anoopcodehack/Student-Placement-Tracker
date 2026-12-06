const express = require('express');
const router = express.Router();
const Student = require('../models/Student');
const Company = require('../models/Company');
const Placement = require('../models/Placement');
const { protect } = require('../middleware/auth');

const AuditSnapshot = require('../models/AuditSnapshot');
const {
  computeMedianCTC,
  computeNAACPlacementRate,
  computeNIRFSalaryStats,
  generateAuditId,
  signAuditSnapshot,
  verifyAuditSnapshot,
} = require('../utils/accreditationAudit');

// GET /api/stats/overview - main dashboard numbers
router.get('/overview', protect, async (req, res) => {
  try {
    const { batch } = req.query;
    const filter = batch ? { batch: parseInt(batch, 10) } : {};

    const [totalStudents, placedStudents, totalCompanies, placements] = await Promise.all([
      Student.countDocuments(filter),
      Student.countDocuments({ ...filter, isPlaced: true }),
      Company.countDocuments(),
      Placement.find(filter.batch ? {} : {})
        .populate('student', 'batch branch')
        .lean()
    ]);

    const filteredPlacements = batch
      ? placements.filter(p => p.student?.batch === parseInt(batch, 10))
      : placements;

    const nirfStats = computeNIRFSalaryStats(filteredPlacements);
    const placementRate = computeNAACPlacementRate(placedStudents, totalStudents);

    res.json({
      success: true,
      data: {
        totalStudents,
        placedStudents,
        unplacedStudents: Math.max(0, totalStudents - placedStudents),
        totalCompanies,
        placementRate,
        avgPackage: nirfStats.avgPackage,
        medianPackage: nirfStats.medianPackage,
        medianMethod: nirfStats.medianMethod,
        cohortSize: nirfStats.cohortSize,
        middleValues: nirfStats.middleValues,
        maxPackage: nirfStats.maxPackage,
        minPackage: nirfStats.minPackage,
        totalOffers: nirfStats.totalConfirmedOffers,
        salaryBrackets: nirfStats.brackets,
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/stats/naac-audit - computes statutory NAAC Criterion 5.2.1 & NIRF metrics and seals snapshot with SHA-256 + HMAC
router.post('/naac-audit', protect, async (req, res) => {
  try {
    const rawBatch = req.body?.batch;
    const rawBranch = req.body?.branch;
    const parsedBatch = rawBatch && rawBatch !== 'All' && rawBatch !== 'All Batches'
      ? parseInt(String(rawBatch).replace(/\D/g, ''), 10)
      : null;
    const branchFilter = rawBranch && rawBranch !== 'All' ? String(rawBranch).trim() : null;

    const studentFilter = {};
    if (parsedBatch && !Number.isNaN(parsedBatch)) studentFilter.batch = parsedBatch;
    if (branchFilter) studentFilter.branch = branchFilter;

    const [students, totalCompanies, placements] = await Promise.all([
      Student.find(studentFilter).select('branch batch isPlaced').lean(),
      Company.countDocuments(),
      Placement.find().populate('student', 'batch branch').lean(),
    ]);

    const totalStudents = students.length;
    const placedStudents = students.filter(s => s.isPlaced).length;
    const placementRate = computeNAACPlacementRate(placedStudents, totalStudents);

    const filteredPlacements = placements.filter(p => {
      if (!p.student || p.isRevoked) return false;
      if (parsedBatch && p.student.batch !== parsedBatch) return false;
      if (branchFilter && p.student.branch !== branchFilter) return false;
      return !p.status || p.status === 'Confirmed';
    });

    const nirfStats = computeNIRFSalaryStats(filteredPlacements);

    // Group students and offers by branch for NAAC Criterion 5.2.1 departmental matrix
    const branchMap = new Map();
    students.forEach(s => {
      const br = s.branch || 'Other';
      if (!branchMap.has(br)) {
        branchMap.set(br, { branch: br, total: 0, placed: 0, packages: [] });
      }
      const entry = branchMap.get(br);
      entry.total += 1;
      if (s.isPlaced) entry.placed += 1;
    });

    filteredPlacements.forEach(p => {
      const br = p.student?.branch || 'Other';
      if (!branchMap.has(br)) {
        branchMap.set(br, { branch: br, total: 0, placed: 0, packages: [] });
      }
      const pkg = Number(p.package);
      if (Number.isFinite(pkg) && pkg > 0) {
        branchMap.get(br).packages.push(pkg);
      }
    });

    const branchBreakdown = Array.from(branchMap.values())
      .map(entry => {
        const med = computeMedianCTC(entry.packages);
        const avg = entry.packages.length
          ? parseFloat((entry.packages.reduce((a, b) => a + b, 0) / entry.packages.length).toFixed(2))
          : 0;
        const max = entry.packages.length ? parseFloat(Math.max(...entry.packages).toFixed(2)) : 0;
        return {
          branch: entry.branch,
          total: entry.total,
          placed: entry.placed,
          rate: computeNAACPlacementRate(entry.placed, entry.total),
          avgPackage: avg,
          medianPackage: med.medianPackage,
          maxPackage: max,
        };
      })
      .sort((a, b) => a.branch.localeCompare(b.branch));

    const batchLabel = parsedBatch ? `Batch ${parsedBatch}` : 'All Batches (Aggregate)';
    const branchLabel = branchFilter || 'All';
    const reportRef = String(
      req.body?.reportRef || `SCEM/NAAC-5.2.1/${parsedBatch || new Date().getFullYear()}`
    ).trim();
    const auditId = generateAuditId();

    const metrics = {
      totalStudents,
      placedStudents,
      unplacedStudents: Math.max(0, totalStudents - placedStudents),
      placementRate,
      avgPackage: nirfStats.avgPackage,
      medianPackage: nirfStats.medianPackage,
      medianMethod: nirfStats.medianMethod,
      cohortSize: nirfStats.cohortSize,
      middleValues: nirfStats.middleValues,
      maxPackage: nirfStats.maxPackage,
      minPackage: nirfStats.minPackage,
      totalOffers: nirfStats.totalConfirmedOffers,
      totalCompanies,
      brackets: nirfStats.brackets,
      branchBreakdown,
    };

    const seal = signAuditSnapshot({
      auditId,
      reportRef,
      batch: batchLabel,
      branch: branchLabel,
      ...metrics,
    });

    await AuditSnapshot.create({
      auditId: seal.auditId,
      reportRef,
      batch: batchLabel,
      branch: branchLabel,
      metrics,
      checksumSha256: seal.checksumSha256,
      hmacSignature: seal.hmacSignature,
      algorithm: seal.algorithm,
      canonicalTimestamp: seal.canonicalTimestamp,
      generatedBy: req.user?.id || req.user?._id || null,
    });

    res.status(201).json({
      success: true,
      data: {
        auditId: seal.auditId,
        reportRef,
        batch: batchLabel,
        branch: branchLabel,
        metrics,
        cryptography: {
          checksumSha256: seal.checksumSha256,
          hmacSignature: seal.hmacSignature,
          algorithm: seal.algorithm,
          canonicalTimestamp: seal.canonicalTimestamp,
          verifyPath: `/verify/${seal.auditId}`,
        },
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/stats/verify-audit/:auditId - Public cryptographic verification of NAAC/NIRF audit snapshot (no student PII exposed)
router.get('/verify-audit/:auditId', async (req, res) => {
  try {
    const cleanAuditId = String(req.params.auditId || '').trim().toUpperCase();
    const suppliedChecksum = req.query?.checksum ? String(req.query.checksum).trim().toLowerCase() : null;

    const snapshot = await AuditSnapshot.findOne({ auditId: cleanAuditId }).lean();
    if (!snapshot) {
      return res.status(404).json({
        success: false,
        status: 'NOT_FOUND',
        message: 'No NAAC/NIRF accreditation audit record found for this Audit ID.',
      });
    }

    const verification = verifyAuditSnapshot(
      {
        auditId: snapshot.auditId,
        reportRef: snapshot.reportRef,
        batch: snapshot.batch,
        branch: snapshot.branch,
        ...snapshot.metrics,
        canonicalTimestamp: snapshot.canonicalTimestamp,
      },
      snapshot.checksumSha256,
      snapshot.hmacSignature
    );

    const clientChecksumMatch = suppliedChecksum
      ? verification.recomputedChecksum.toLowerCase() === suppliedChecksum
      : true;

    const isAuthentic = verification.valid && clientChecksumMatch;

    return res.status(isAuthentic ? 200 : 409).json({
      success: isAuthentic,
      status: isAuthentic ? 'VERIFIED' : 'TAMPERED',
      message: isAuthentic
        ? 'NAAC/NIRF statutory audit integrity verified. Metrics match cryptographic seal.'
        : 'Checksum mismatch detected! Audit metrics do not match institutional cryptographic signature.',
      data: {
        auditId: snapshot.auditId,
        reportRef: snapshot.reportRef,
        batch: snapshot.batch,
        branch: snapshot.branch,
        metrics: snapshot.metrics,
        cryptography: {
          checksumSha256: snapshot.checksumSha256,
          recomputedChecksum: verification.recomputedChecksum,
          algorithm: snapshot.algorithm,
          canonicalTimestamp: snapshot.canonicalTimestamp,
          digestMatch: verification.digestMatch,
          signatureMatch: verification.signatureMatch,
          clientChecksumMatch,
        },
        createdAt: snapshot.createdAt,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/stats/branch-wise
router.get('/branch-wise', protect, async (req, res) => {
  try {
    const { batch } = req.query;
    const matchStage = batch ? { batch: parseInt(batch) } : {};
    const data = await Student.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: '$branch',
          total: { $sum: 1 },
          placed: { $sum: { $cond: ['$isPlaced', 1, 0] } },
          avgCGPA: { $avg: '$cgpa' },
        }
      },
      { $sort: { placed: -1 } }
    ]);
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/stats/package-distribution
router.get('/package-distribution', protect, async (req, res) => {
  try {
    const placements = await Placement.find({ status: 'Confirmed' }).select('package');
    const brackets = { '0-5': 0, '5-10': 0, '10-15': 0, '15-20': 0, '20+': 0 };
    placements.forEach(p => {
      if (p.package <= 5) brackets['0-5']++;
      else if (p.package <= 10) brackets['5-10']++;
      else if (p.package <= 15) brackets['10-15']++;
      else if (p.package <= 20) brackets['15-20']++;
      else brackets['20+']++;
    });
    res.json({ success: true, data: Object.entries(brackets).map(([range, count]) => ({ range, count })) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/stats/company-wise
router.get('/company-wise', protect, async (req, res) => {
  try {
    const data = await Placement.aggregate([
      {
        $group: {
          _id: '$company',
          offers: { $sum: 1 },
          avgPackage: { $avg: '$package' },
          maxPackage: { $max: '$package' },
        }
      },
      { $lookup: { from: 'companies', localField: '_id', foreignField: '_id', as: 'company' } },
      { $unwind: '$company' },
      { $project: { name: '$company.name', industry: '$company.industry', offers: 1, avgPackage: 1, maxPackage: 1 } },
      { $sort: { offers: -1 } },
      { $limit: 10 }
    ]);
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/stats/monthly-trend
router.get('/monthly-trend', protect, async (req, res) => {
  try {
    const data = await Placement.aggregate([
      {
        $group: {
          _id: { year: { $year: '$dateOfOffer' }, month: { $month: '$dateOfOffer' } },
          count: { $sum: 1 },
          avgPackage: { $avg: '$package' },
        }
      },
      { $sort: { '_id.year': 1, '_id.month': 1 } },
      { $limit: 12 }
    ]);
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const formatted = data.map(d => ({
      month: `${months[d._id.month - 1]} ${d._id.year}`,
      offers: d.count,
      avgPackage: parseFloat(d.avgPackage.toFixed(2)),
    }));
    res.json({ success: true, data: formatted });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/stats/batches
router.get('/batches', protect, async (req, res) => {
  try {
    const batches = await Student.distinct('batch');
    res.json({ success: true, data: batches.sort((a, b) => b - a) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
