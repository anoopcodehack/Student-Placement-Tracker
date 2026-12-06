const crypto = require('crypto');
const { safeHexCompare } = require('./offerCrypto');

const AUDIT_SIGNING_ALGORITHM = 'SHA-256 + HMAC-SHA256';

function getAuditSigningSecret() {
  return (
    process.env.AUDIT_SIGNING_SECRET ||
    process.env.OFFER_SIGNING_SECRET ||
    process.env.JWT_SECRET ||
    'placetrack_naac_nirf_audit_secret_2027'
  );
}

/**
 * Generates a unique, human-readable statutory audit identifier.
 * Format: NAAC-521-<YEAR>-<6_HEX>
 */
function generateAuditId(dateInput = new Date()) {
  const dateObj = dateInput ? new Date(dateInput) : new Date();
  const year = Number.isNaN(dateObj.getTime()) ? new Date().getFullYear() : dateObj.getFullYear();
  const token = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `NAAC-521-${year}-${token}`;
}

/**
 * Computes statutory NIRF/NAAC Median CTC with exact even/odd cohort handling.
 * - Odd cohort size (2k + 1): sorted[k]
 * - Even cohort size (2k): average of sorted[k - 1] and sorted[k], rounded to 2 decimals
 * Non-numeric or non-positive values are ignored.
 */
function computeMedianCTC(packages = []) {
  const sorted = (Array.isArray(packages) ? packages : [])
    .map(val => Number(val))
    .filter(val => Number.isFinite(val) && val > 0)
    .sort((a, b) => a - b);

  const n = sorted.length;
  if (n === 0) {
    return {
      medianPackage: 0,
      medianMethod: 'empty',
      cohortSize: 0,
      middleValues: [],
    };
  }

  const mid = Math.floor(n / 2);
  if (n % 2 === 1) {
    const exact = parseFloat(sorted[mid].toFixed(2));
    return {
      medianPackage: exact,
      medianMethod: 'odd_middle',
      cohortSize: n,
      middleValues: [exact],
    };
  }

  const left = sorted[mid - 1];
  const right = sorted[mid];
  const avg = parseFloat(((left + right) / 2).toFixed(2));
  return {
    medianPackage: avg,
    medianMethod: 'even_average',
    cohortSize: n,
    middleValues: [parseFloat(left.toFixed(2)), parseFloat(right.toFixed(2))],
  };
}

/**
 * Official NAAC Criterion 5.2.1 Placement Rate formula:
 * (Number of outgoing students placed / Total outgoing graduating cohort) * 100
 */
function computeNAACPlacementRate(placedStudents = 0, totalOutgoingStudents = 0) {
  const placed = Math.max(0, Number(placedStudents) || 0);
  const total = Math.max(0, Number(totalOutgoingStudents) || 0);
  if (total <= 0) return 0;
  const clampedPlaced = Math.min(placed, total);
  return parseFloat(((clampedPlaced / total) * 100).toFixed(2));
}

/**
 * Computes full NIRF & NAAC salary statistics from placement records.
 * Expects each record to have { package, status? }.
 */
function computeNIRFSalaryStats(placements = []) {
  const confirmed = (Array.isArray(placements) ? placements : []).filter(p => {
    if (!p || p.isRevoked) return false;
    if (!p.status) return true;
    return p.status === 'Confirmed';
  });

  const packages = confirmed
    .map(p => Number(p.package))
    .filter(val => Number.isFinite(val) && val > 0);

  const { medianPackage, medianMethod, cohortSize, middleValues } = computeMedianCTC(packages);
  const sum = packages.reduce((acc, v) => acc + v, 0);
  const avgPackage = packages.length ? parseFloat((sum / packages.length).toFixed(2)) : 0;
  const maxPackage = packages.length ? parseFloat(Math.max(...packages).toFixed(2)) : 0;
  const minPackage = packages.length ? parseFloat(Math.min(...packages).toFixed(2)) : 0;

  const brackets = {
    under5L: packages.filter(v => v < 5).length,
    between5And10L: packages.filter(v => v >= 5 && v < 10).length,
    between10And20L: packages.filter(v => v >= 10 && v < 20).length,
    above20L: packages.filter(v => v >= 20).length,
  };

  return {
    totalConfirmedOffers: confirmed.length,
    avgPackage,
    medianPackage,
    medianMethod,
    cohortSize,
    middleValues,
    maxPackage,
    minPackage,
    brackets,
  };
}

/**
 * Builds deterministic canonical JSON string for statutory accreditation metrics
 * so any post-export manipulation (inflating placement ratio or median CTC) breaks verification.
 */
function buildCanonicalAuditPayload(auditData = {}) {
  const normalizedBranches = (Array.isArray(auditData.branchBreakdown) ? auditData.branchBreakdown : [])
    .map(b => ({
      branch: String(b.branch || b._id || 'Other').trim(),
      total: Number(b.total || 0),
      placed: Number(b.placed || 0),
      rate: Number(b.rate || 0).toFixed(2),
      avgPackage: Number(b.avgPackage || 0).toFixed(2),
      medianPackage: Number(b.medianPackage || 0).toFixed(2),
      maxPackage: Number(b.maxPackage || 0).toFixed(2),
    }))
    .sort((a, b) => a.branch.localeCompare(b.branch));

  const isoTimestamp = auditData.canonicalTimestamp
    ? String(auditData.canonicalTimestamp)
    : new Date().toISOString().slice(0, 19) + 'Z';

  const canonicalObj = {
    schema: 'NAAC-5.2.1-NIRF-V1',
    auditId: String(auditData.auditId || '').trim().toUpperCase(),
    reportRef: String(auditData.reportRef || '').trim(),
    batch: String(auditData.batch || 'All Batches').trim(),
    branch: String(auditData.branch || 'All').trim(),
    totalStudents: Number(auditData.totalStudents || 0),
    placedStudents: Number(auditData.placedStudents || 0),
    unplacedStudents: Number(auditData.unplacedStudents || 0),
    placementRate: Number(auditData.placementRate || 0).toFixed(2),
    avgPackage: Number(auditData.avgPackage || 0).toFixed(2),
    medianPackage: Number(auditData.medianPackage || 0).toFixed(2),
    medianMethod: String(auditData.medianMethod || 'empty'),
    maxPackage: Number(auditData.maxPackage || 0).toFixed(2),
    totalOffers: Number(auditData.totalOffers || 0),
    totalCompanies: Number(auditData.totalCompanies || 0),
    branchBreakdown: normalizedBranches,
    canonicalTimestamp: isoTimestamp,
  };

  return JSON.stringify(canonicalObj);
}

/**
 * Computes SHA-256 payload digest of the canonical NAAC/NIRF audit snapshot.
 */
function computeAuditDigest(auditData = {}) {
  const canonical = buildCanonicalAuditPayload(auditData);
  return crypto.createHash('sha256').update(canonical, 'utf8').digest('hex');
}

/**
 * Signs an accreditation audit snapshot with SHA-256 digest + institutional HMAC-SHA256 seal.
 */
function signAuditSnapshot(auditData = {}, secret = getAuditSigningSecret()) {
  const auditId = String(auditData.auditId || generateAuditId()).trim().toUpperCase();
  const canonicalTimestamp = auditData.canonicalTimestamp || new Date().toISOString().slice(0, 19) + 'Z';
  const normalizedData = { ...auditData, auditId, canonicalTimestamp };
  const checksumSha256 = computeAuditDigest(normalizedData);
  const hmacSignature = crypto
    .createHmac('sha256', secret)
    .update(`${auditId}:${checksumSha256}`, 'utf8')
    .digest('hex');

  return {
    auditId,
    checksumSha256,
    hmacSignature,
    algorithm: AUDIT_SIGNING_ALGORITHM,
    canonicalTimestamp,
  };
}

/**
 * Verifies an audit snapshot's integrity using constant-time hex comparison.
 */
function verifyAuditSnapshot(auditData = {}, storedChecksum, storedSignature, secret = getAuditSigningSecret()) {
  const recomputedChecksum = computeAuditDigest(auditData);
  const expectedSignature = crypto
    .createHmac('sha256', secret)
    .update(`${String(auditData.auditId || '').trim().toUpperCase()}:${recomputedChecksum}`, 'utf8')
    .digest('hex');

  const digestMatch = safeHexCompare(recomputedChecksum, storedChecksum || '');
  const signatureMatch = storedSignature ? safeHexCompare(expectedSignature, storedSignature) : true;

  return {
    valid: digestMatch && signatureMatch,
    digestMatch,
    signatureMatch,
    recomputedChecksum,
  };
}

module.exports = {
  AUDIT_SIGNING_ALGORITHM,
  generateAuditId,
  computeMedianCTC,
  computeNAACPlacementRate,
  computeNIRFSalaryStats,
  buildCanonicalAuditPayload,
  computeAuditDigest,
  signAuditSnapshot,
  verifyAuditSnapshot,
};
