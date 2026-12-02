const express = require('express');
const router = express.Router();
const Placement = require('../models/Placement');
const Student = require('../models/Student');
const Company = require('../models/Company');
const { protect, adminOnly } = require('../middleware/auth');
const { sendResultEmail } = require('../utils/emailService');
const { signOfferCertificate } = require('../utils/offerCrypto');

/**
 * Helper to sign and persist cryptographic Digital Offer Certificate metadata onto a placement.
 */
async function mintOfferCertificate(placement, student, company, adminUserId = null) {
  const proof = signOfferCertificate({
    verificationId: placement.verificationId || undefined,
    placementId: placement._id,
    studentId: student?._id || placement.student,
    companyId: company?._id || placement.company,
    studentName: student?.name || '',
    companyName: company?.name || '',
    role: placement.role,
    offerType: placement.offerType,
    packageLPA: placement.package,
    dateOfOffer: placement.dateOfOffer,
  });

  placement.verificationId = proof.verificationId;
  placement.certificateHash = proof.certificateHash;
  placement.certificateSignature = proof.certificateSignature;
  placement.isVerified = true;
  placement.isRevoked = false;
  placement.revokedReason = '';
  placement.verifiedAt = proof.verifiedAt;
  if (adminUserId) placement.verifiedBy = adminUserId;
  placement.status = 'Confirmed';
  await placement.save();
  return placement;
}

router.get('/', protect, async (req, res) => {
  try {
    const { company, offerType, status } = req.query;
    const query = {};
    if (company) query.company = company;
    if (offerType) query.offerType = offerType;
    if (status) query.status = status;
    const placements = await Placement.find(query)
      .populate('student', 'name rollNo branch batch cgpa email')
      .populate('company', 'name industry type')
      .sort({ dateOfOffer: -1 });
    res.json({ success: true, data: placements });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.post('/', protect, adminOnly, async (req, res) => {
  try {
    const placement = await Placement.create(req.body);

    // Update student placement status
    await Student.findByIdAndUpdate(req.body.student, {
      isPlaced: true,
      'placementDetails.company': req.body.company,
      'placementDetails.package': req.body.package,
      'placementDetails.role': req.body.role,
      'placementDetails.offerType': req.body.offerType,
      'placementDetails.dateOfOffer': req.body.dateOfOffer,
    });

    // Update company hired count
    await Company.findByIdAndUpdate(req.body.company, { $inc: { studentsHired: 1 } });

    const student = await Student.findById(req.body.student);
    const company = await Company.findById(req.body.company);

    // Auto-issue cryptographic Digital Offer Certificate when Confirmed
    if (placement.status === 'Confirmed') {
      await mintOfferCertificate(placement, student, company, req.user?._id);
    }

    // Send congratulations email
    if (student?.email) {
      try {
        await sendResultEmail({
          to: student.email,
          studentName: student.name,
          companyName: company?.name || 'the company',
          role: req.body.role || 'Software Engineer',
          package: req.body.package,
          status: 'selected',
        });
        console.log(`📧 Result email sent to ${student.email}`);
      } catch (emailErr) {
        console.error('❌ Result email failed:', emailErr.message);
      }
    }

    const populated = await placement.populate([
      { path: 'student', select: 'name rollNo branch batch cgpa email' },
      { path: 'company', select: 'name industry type' }
    ]);

    res.status(201).json({ success: true, data: populated });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

/**
 * POST /api/placements/:id/issue-certificate
 * Admin verifies a placement and cryptographically signs an Official Digital Offer Certificate.
 */
router.post('/:id/issue-certificate', protect, adminOnly, async (req, res) => {
  try {
    const placement = await Placement.findById(req.params.id);
    if (!placement) return res.status(404).json({ success: false, message: 'Placement not found' });

    const student = await Student.findById(placement.student);
    const company = await Company.findById(placement.company);
    if (!student || !company) {
      return res.status(400).json({ success: false, message: 'Linked student or company record missing' });
    }

    await mintOfferCertificate(placement, student, company, req.user?._id);

    const populated = await placement.populate([
      { path: 'student', select: 'name rollNo branch batch cgpa email' },
      { path: 'company', select: 'name industry type' }
    ]);

    res.json({
      success: true,
      message: `Digital Offer Certificate issued (${placement.verificationId})`,
      data: populated,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/**
 * PATCH /api/placements/:id/revoke-certificate
 * Admin revokes a previously signed Offer Certificate if rescinded or invalid.
 */
router.patch('/:id/revoke-certificate', protect, adminOnly, async (req, res) => {
  try {
    const placement = await Placement.findById(req.params.id);
    if (!placement) return res.status(404).json({ success: false, message: 'Placement not found' });

    placement.isRevoked = true;
    placement.revokedReason = req.body.reason || 'Revoked by Placement Cell Administration';
    await placement.save();

    const populated = await placement.populate([
      { path: 'student', select: 'name rollNo branch batch cgpa email' },
      { path: 'company', select: 'name industry type' }
    ]);

    res.json({
      success: true,
      message: `Certificate ${placement.verificationId || ''} revoked`,
      data: populated,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.delete('/:id', protect, adminOnly, async (req, res) => {
  try {
    const placement = await Placement.findById(req.params.id);
    if (!placement) return res.status(404).json({ success: false, message: 'Not found' });

    await Student.findByIdAndUpdate(placement.student, {
      isPlaced: false,
      placementDetails: {}
    });
    await Company.findByIdAndUpdate(placement.company, { $inc: { studentsHired: -1 } });
    await placement.deleteOne();
    res.json({ success: true, message: 'Placement record deleted' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
module.exports.mintOfferCertificate = mintOfferCertificate;
