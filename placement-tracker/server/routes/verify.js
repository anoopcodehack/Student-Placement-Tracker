const express = require('express');
const router = express.Router();
const Placement = require('../models/Placement');
const { verifyOfferCertificate } = require('../utils/offerCrypto');

/**
 * GET /api/verify/:verificationId
 * PUBLIC route (no authentication required) for recruiters, company HR, and auditors
 * to cryptographically verify an offer letter via QR code scan.
 * Strictly strips sensitive student PII (email, phone, CGPA, USN, backlogs, notes).
 */
router.get('/:verificationId', async (req, res) => {
  try {
    const rawId = String(req.params.verificationId || '').trim().toUpperCase();
    const querySig = String(req.query.sig || '').trim();

    if (!rawId) {
      return res.status(400).json({
        success: false,
        status: 'INVALID_REQUEST',
        message: 'Verification ID is required',
      });
    }

    const placement = await Placement.findOne({ verificationId: rawId })
      .populate('student', 'name branch batch')
      .populate('company', 'name industry type website')
      .lean();

    if (!placement) {
      return res.status(404).json({
        success: false,
        status: 'NOT_FOUND',
        message: `No verified placement offer found for ID "${rawId}". This certificate may be forged or invalid.`,
      });
    }

    const offerData = {
      verificationId: placement.verificationId,
      placementId: placement._id,
      studentId: placement.student?._id,
      companyId: placement.company?._id,
      studentName: placement.student?.name,
      companyName: placement.company?.name,
      role: placement.role,
      offerType: placement.offerType,
      packageLPA: placement.package,
      dateOfOffer: placement.dateOfOffer,
    };

    const tamperCheck = verifyOfferCertificate(offerData, {
      verificationId: placement.verificationId,
      certificateHash: placement.certificateHash,
      certificateSignature: placement.certificateSignature,
      isVerified: placement.isVerified,
      isRevoked: placement.isRevoked,
      querySig,
    });

    // Return ONLY non-sensitive verified offer fields (zero PII leakage)
    return res.json({
      success: tamperCheck.authentic,
      status: tamperCheck.status,
      data: {
        verificationId: placement.verificationId,
        studentName: placement.student?.name || 'Verified Candidate',
        branch: placement.student?.branch || '',
        batch: placement.student?.batch || '',
        companyName: placement.company?.name || 'Verified Employer',
        companyIndustry: placement.company?.industry || '',
        designation: placement.role,
        offerType: placement.offerType,
        packageLPA: placement.package,
        location: placement.location || '',
        dateOfOffer: placement.dateOfOffer,
        verifiedAt: placement.verifiedAt,
        isRevoked: Boolean(placement.isRevoked),
        revokedReason: placement.isRevoked ? placement.revokedReason : '',
        cryptography: {
          algorithm: tamperCheck.algorithm,
          certificateHash: placement.certificateHash,
          signaturePreview: placement.certificateSignature
            ? `${placement.certificateSignature.slice(0, 16)}...${placement.certificateSignature.slice(-12)}`
            : '',
          hashValid: tamperCheck.hashValid,
          signatureValid: tamperCheck.signatureValid,
          reason: tamperCheck.reason,
        },
        privacyRedacted: ['Email Address', 'Phone Number', 'USN / Roll No', 'CGPA & Academic Scores'],
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Verification error: ' + err.message });
  }
});

module.exports = router;
