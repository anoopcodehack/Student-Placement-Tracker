const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const {
  generateVerificationId,
  computeOfferDigest,
  signOfferCertificate,
  verifyOfferCertificate,
  safeHexCompare,
} = require('../../utils/offerCrypto');

describe('Cryptographically Verified Offer Letters - Unit Tests', () => {
  const sampleOffer = {
    placementId: '65f1a2b3c4d5e6f7a8b9c0d1',
    studentId: '65f1a2b3c4d5e6f7a8b9c0d2',
    companyId: '65f1a2b3c4d5e6f7a8b9c0d3',
    studentName: 'Rahul Sharma',
    companyName: 'Amazon Web Services',
    role: 'SDE-1',
    offerType: 'FTE',
    packageLPA: 16.5,
    dateOfOffer: new Date('2026-11-15T00:00:00.000Z'),
  };

  test('generateVerificationId produces OFFER-YYYY-XXXXXX format', () => {
    const id = generateVerificationId(new Date('2027-02-10'));
    assert.match(id, /^OFFER-2027-[A-F0-9]{6}$/);
  });

  test('signOfferCertificate produces valid SHA-256 hash & HMAC-SHA256 signature that verifies cleanly', () => {
    const proof = signOfferCertificate(sampleOffer, 'test_secret_key');
    assert.equal(proof.certificateHash.length, 64);
    assert.equal(proof.certificateSignature.length, 64);

    const check = verifyOfferCertificate(sampleOffer, {
      ...proof,
      isVerified: true,
      isRevoked: false,
    }, 'test_secret_key');

    assert.equal(check.authentic, true);
    assert.equal(check.status, 'VERIFIED');
    assert.equal(check.hashValid, true);
    assert.equal(check.signatureValid, true);
  });

  test('detects forged CTC inflation (16.5 -> 45.0 LPA) as TAMPERED', () => {
    const proof = signOfferCertificate(sampleOffer, 'test_secret_key');
    const tamperedOffer = { ...sampleOffer, packageLPA: 45.0 };

    const check = verifyOfferCertificate(tamperedOffer, {
      ...proof,
      isVerified: true,
      isRevoked: false,
    }, 'test_secret_key');

    assert.equal(check.authentic, false);
    assert.equal(check.status, 'TAMPERED');
    assert.equal(check.hashValid, false);
  });

  test('detects forged HMAC signature (wrong secret or modified hex) as TAMPERED', () => {
    const proof = signOfferCertificate(sampleOffer, 'attacker_wrong_secret');

    const check = verifyOfferCertificate(sampleOffer, {
      ...proof,
      isVerified: true,
      isRevoked: false,
    }, 'real_institutional_secret');

    assert.equal(check.authentic, false);
    assert.equal(check.status, 'TAMPERED');
    assert.equal(check.hashValid, true);
    assert.equal(check.signatureValid, false);
  });

  test('flags revoked certificate as REVOKED even if signature is intact', () => {
    const proof = signOfferCertificate(sampleOffer, 'test_secret_key');
    const check = verifyOfferCertificate(sampleOffer, {
      ...proof,
      isVerified: true,
      isRevoked: true,
    }, 'test_secret_key');

    assert.equal(check.authentic, false);
    assert.equal(check.status, 'REVOKED');
  });

  test('rejects mismatched QR ?sig prefix parameter', () => {
    const proof = signOfferCertificate(sampleOffer, 'test_secret_key');
    const check = verifyOfferCertificate(sampleOffer, {
      ...proof,
      isVerified: true,
      isRevoked: false,
      querySig: 'deadbeef12345678',
    }, 'test_secret_key');

    assert.equal(check.authentic, false);
    assert.equal(check.status, 'TAMPERED');
  });

  test('safeHexCompare performs constant-time hex comparison safely', () => {
    const digest = computeOfferDigest({ ...sampleOffer, verificationId: 'OFFER-2027-ABCDEF' });
    assert.equal(safeHexCompare(digest, digest), true);
    assert.equal(safeHexCompare(digest, digest.slice(0, -1) + (digest.endsWith('a') ? 'b' : 'a')), false);
    assert.equal(safeHexCompare('abc', 'abcd'), false);
  });
});
