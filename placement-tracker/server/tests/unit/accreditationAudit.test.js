const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  computeMedianCTC,
  computeNAACPlacementRate,
  computeNIRFSalaryStats,
  computeAuditDigest,
  signAuditSnapshot,
  verifyAuditSnapshot,
} = require('../../utils/accreditationAudit');

describe('NAAC & NIRF Statutory Accreditation Audit Engine', () => {
  describe('Even / Odd Cohort Median CTC Calculation', () => {
    it('returns zero and empty method when no valid packages exist', () => {
      const res = computeMedianCTC([0, null, undefined, -4, 'NaN']);
      assert.equal(res.medianPackage, 0);
      assert.equal(res.medianMethod, 'empty');
      assert.equal(res.cohortSize, 0);
    });

    it('computes exact middle package for odd-sized cohort regardless of input order', () => {
      const res = computeMedianCTC([18, 6, 12, 8, 25]);
      assert.equal(res.medianPackage, 12);
      assert.equal(res.medianMethod, 'odd_middle');
      assert.equal(res.cohortSize, 5);
      assert.deepEqual(res.middleValues, [12]);
    });

    it('computes midpoint average for even-sized cohort with decimal precision', () => {
      const res = computeMedianCTC([10.1, 6.4, 8.5, 7.2]);
      assert.equal(res.medianPackage, 7.85);
      assert.equal(res.medianMethod, 'even_average');
      assert.equal(res.cohortSize, 4);
      assert.deepEqual(res.middleValues, [7.2, 8.5]);
    });
  });

  describe('Official NAAC Criterion 5.2.1 Placement Rate Formula', () => {
    it('computes (placed / totalOutgoing) * 100 rounded to 2 decimals', () => {
      assert.equal(computeNAACPlacementRate(45, 60), 75);
      assert.equal(computeNAACPlacementRate(2, 3), 66.67);
    });

    it('handles zero cohort safely without division by zero', () => {
      assert.equal(computeNAACPlacementRate(0, 0), 0);
      assert.equal(computeNAACPlacementRate(5, 0), 0);
    });
  });

  describe('NIRF Salary Brackets & Confirmed Offer Filtering', () => {
    it('filters out revoked/pending offers and computes salary brackets accurately', () => {
      const stats = computeNIRFSalaryStats([
        { package: 4.5, status: 'Confirmed' },
        { package: 8.0, status: 'Confirmed' },
        { package: 15.0, status: 'Confirmed' },
        { package: 24.0, status: 'Confirmed' },
        { package: 50.0, status: 'Revoked' },
      ]);
      assert.equal(stats.totalConfirmedOffers, 4);
      assert.equal(stats.medianPackage, 11.5);
      assert.equal(stats.medianMethod, 'even_average');
      assert.equal(stats.maxPackage, 24);
      assert.deepEqual(stats.brackets, {
        under5L: 1,
        between5And10L: 1,
        between10And20L: 1,
        above20L: 1,
      });
    });
  });

  describe('Cryptographic SHA-256 & HMAC Audit Sealing', () => {
    const baseMetrics = {
      auditId: 'NAAC-521-2027-AB12CD',
      reportRef: 'SCEM/NAAC-5.2.1/2027',
      batch: 'Batch 2027',
      branch: 'All',
      totalStudents: 120,
      placedStudents: 96,
      unplacedStudents: 24,
      placementRate: 80,
      avgPackage: 11.4,
      medianPackage: 9.8,
      medianMethod: 'even_average',
      maxPackage: 32.0,
      totalOffers: 102,
      totalCompanies: 28,
      canonicalTimestamp: '2027-05-01T10:00:00Z',
      branchBreakdown: [
        { branch: 'CSE', total: 60, placed: 54, rate: 90, avgPackage: 12.5, medianPackage: 10.5, maxPackage: 32 },
        { branch: 'ECE', total: 60, placed: 42, rate: 70, avgPackage: 10.3, medianPackage: 8.8, maxPackage: 22 },
      ],
    };

    it('produces order-invariant SHA-256 checksums and passes verification', () => {
      const seal = signAuditSnapshot(baseMetrics, 'test_audit_secret');
      const reorderedBranches = {
        ...baseMetrics,
        branchBreakdown: [...baseMetrics.branchBreakdown].reverse(),
      };
      const digestA = computeAuditDigest(baseMetrics);
      const digestB = computeAuditDigest(reorderedBranches);
      assert.equal(digestA, digestB);
      assert.equal(seal.checksumSha256, digestA);

      const verified = verifyAuditSnapshot(reorderedBranches, seal.checksumSha256, seal.hmacSignature, 'test_audit_secret');
      assert.equal(verified.valid, true);
      assert.equal(verified.digestMatch, true);
      assert.equal(verified.signatureMatch, true);
    });

    it('detects tampering when statutory placement rate or median CTC is altered', () => {
      const seal = signAuditSnapshot(baseMetrics, 'test_audit_secret');
      const tampered = { ...baseMetrics, medianPackage: 14.5 };
      const check = verifyAuditSnapshot(tampered, seal.checksumSha256, seal.hmacSignature, 'test_audit_secret');
      assert.equal(check.valid, false);
      assert.equal(check.digestMatch, false);
    });
  });
});
