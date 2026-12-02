const crypto = require('crypto');

const SIGNING_ALGORITHM = 'SHA-256 + HMAC-SHA256';

function getSigningSecret() {
  return (
    process.env.OFFER_SIGNING_SECRET ||
    process.env.JWT_SECRET ||
    'placetrack_institutional_offer_signing_secret_2027'
  );
}

/**
 * Generates a unique, human-readable certificate verification identifier.
 * Format: OFFER-<YEAR>-<6_ALPHANUMERIC>
 */
function generateVerificationId(dateInput = new Date()) {
  const dateObj = dateInput ? new Date(dateInput) : new Date();
  const year = Number.isNaN(dateObj.getTime()) ? new Date().getFullYear() : dateObj.getFullYear();
  const token = crypto.randomBytes(4).toString('hex').toUpperCase().slice(0, 6);
  return `OFFER-${year}-${token}`;
}

/**
 * Builds a deterministic canonical string representation of placement offer attributes
 * so even minor tampering (e.g., inflating package LPA or changing company/role) alters the hash.
 */
function buildCanonicalPayload({
  verificationId,
  placementId,
  studentId,
  companyId,
  studentName,
  companyName,
  role,
  offerType,
  packageLPA,
  dateOfOffer,
}) {
  const isoDate = dateOfOffer ? new Date(dateOfOffer).toISOString().slice(0, 10) : '';
  const canonicalObj = {
    v: 1,
    verificationId: String(verificationId || '').trim().toUpperCase(),
    placementId: String(placementId || '').trim(),
    studentId: String(studentId || '').trim(),
    companyId: String(companyId || '').trim(),
    studentName: String(studentName || '').trim(),
    companyName: String(companyName || '').trim(),
    role: String(role || '').trim(),
    offerType: String(offerType || 'FTE').trim(),
    packageLPA: Number(packageLPA || 0).toFixed(2),
    dateOfOffer: isoDate,
  };
  return JSON.stringify(canonicalObj);
}

/**
 * Computes the SHA-256 hex digest of the canonical offer payload.
 */
function computeOfferDigest(offerData) {
  const canonical = buildCanonicalPayload(offerData);
  return crypto.createHash('sha256').update(canonical, 'utf8').digest('hex');
}

/**
 * Signs a placement offer record, returning verificationId, SHA-256 payload digest,
 * and institutional HMAC-SHA256 signature.
 */
function signOfferCertificate(offerData, secret = getSigningSecret()) {
  const verificationId = offerData.verificationId || generateVerificationId(offerData.dateOfOffer);
  const payloadWithId = { ...offerData, verificationId };
  const certificateHash = computeOfferDigest(payloadWithId);
  const certificateSignature = crypto
    .createHmac('sha256', secret)
    .update(`${verificationId}:${certificateHash}`, 'utf8')
    .digest('hex');

  return {
    verificationId,
    certificateHash,
    certificateSignature,
    algorithm: SIGNING_ALGORITHM,
    verifiedAt: new Date(),
  };
}

/**
 * Constant-time hex equality check preventing timing side-channel attacks.
 */
function safeHexCompare(hexA, hexB) {
  if (typeof hexA !== 'string' || typeof hexB !== 'string') return false;
  if (hexA.length === 0 || hexA.length !== hexB.length) return false;
  try {
    const bufA = Buffer.from(hexA, 'hex');
    const bufB = Buffer.from(hexB, 'hex');
    if (bufA.length === 0 || bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  } catch {
    return false;
  }
}

/**
 * Independently recomputes both the SHA-256 content hash and HMAC-SHA256 institutional
 * signature to detect forged signatures, altered database fields, or revoked certificates.
 */
function verifyOfferCertificate(offerData, storedProof = {}, secret = getSigningSecret()) {
  const {
    verificationId = '',
    certificateHash = '',
    certificateSignature = '',
    isVerified = false,
    isRevoked = false,
    querySig = '',
  } = storedProof;

  if (!isVerified || !verificationId || !certificateHash || !certificateSignature) {
    return {
      authentic: false,
      status: 'UNVERIFIED',
      hashValid: false,
      signatureValid: false,
      reason: 'Offer has not been cryptographically signed by the Placement Cell.',
      algorithm: SIGNING_ALGORITHM,
    };
  }

  const expectedHash = computeOfferDigest({ ...offerData, verificationId });
  const hashValid = safeHexCompare(expectedHash, certificateHash);

  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(`${verificationId}:${certificateHash}`, 'utf8')
    .digest('hex');
  const signatureValid = safeHexCompare(expectedSig, certificateSignature);

  const queryPrefixValid = !querySig || certificateHash.toLowerCase().startsWith(String(querySig).toLowerCase());

  if (isRevoked) {
    return {
      authentic: false,
      status: 'REVOKED',
      hashValid,
      signatureValid,
      reason: 'This Digital Offer Certificate was revoked by the institution.',
      algorithm: SIGNING_ALGORITHM,
    };
  }

  if (!hashValid || !signatureValid || !queryPrefixValid) {
    return {
      authentic: false,
      status: 'TAMPERED',
      hashValid,
      signatureValid,
      reason: 'Cryptographic integrity check failed — record or signature mismatch detected.',
      algorithm: SIGNING_ALGORITHM,
    };
  }

  return {
    authentic: true,
    status: 'VERIFIED',
    hashValid: true,
    signatureValid: true,
    reason: 'Cryptographic SHA-256 digest and institutional HMAC signature verified.',
    algorithm: SIGNING_ALGORITHM,
  };
}

module.exports = {
  SIGNING_ALGORITHM,
  generateVerificationId,
  buildCanonicalPayload,
  computeOfferDigest,
  signOfferCertificate,
  verifyOfferCertificate,
  safeHexCompare,
};
