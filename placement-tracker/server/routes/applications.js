const express = require('express');
const router = express.Router();
const Company = require('../models/Company');
const Student = require('../models/Student');
const User = require('../models/User');
const DriveApplication = require('../models/DriveApplication');
const { protect, adminOnly } = require('../middleware/auth');
const { ensureStudentForUser } = require('../utils/studentHelper');
const {
  emitNotification,
  emitDriveTickerUpdate,
  emitRoundShortlistPush,
} = require('../socket/socketHandler');
const { evaluateEligibility } = require('../utils/eligibilityHelper');
const {
  flashLimiter,
  idempotencyManager,
  reserveDriveSlot,
  releaseDriveSlot,
} = require('../utils/flashDriveEngine');
const { recordFlashConflict } = require('../utils/telemetry');

// ── GET /api/applications/drives — list all company drives with eligibility & application state
router.get('/drives', protect, async (req, res) => {
  try {
    const companies = await Company.find({}).sort({ visitDate: -1, createdAt: -1 });

    let student = null;
    const isStudentUser = req.user.isStudent || req.user.role === 'student' || Boolean(req.user.rollNo);

    if (isStudentUser) {
      student = await ensureStudentForUser(req.user);
    }

    // Get applicant counts per company
    const applicantCounts = await DriveApplication.aggregate([
      { $group: { _id: '$company', count: { $sum: 1 } } }
    ]);
    const countsMap = {};
    applicantCounts.forEach(item => {
      countsMap[item._id.toString()] = item.count;
    });

    // Get student's existing applications
    let studentApplicationsMap = {};
    if (student) {
      const myApps = await DriveApplication.find({ student: student._id });
      myApps.forEach(app => {
        studentApplicationsMap[app.company.toString()] = {
          _id: app._id,
          status: app.status,
          notes: app.notes || '',
          appliedAt: app.appliedAt,
        };
      });
    }

    const drives = companies.map(company => {
      const companyId = company._id.toString();
      const currentCount = Math.max(countsMap[companyId] || 0, company.registeredCount || 0);
      const application = studentApplicationsMap[companyId] || null;
      const hasApplied = Boolean(application);

      let eligibility = { isEligible: true, checks: [] };
      if (student) {
        eligibility = evaluateEligibility(student, company);
      }

      const isFlash = Boolean(company.isFlashDrive);
      const maxSlots = company.maxSlots || 0;
      const isSlotFull = Boolean(isFlash && maxSlots > 0 && currentCount >= maxSlots);
      const slotsRemaining = isFlash && maxSlots > 0 ? Math.max(0, maxSlots - currentCount) : null;

      return {
        _id: company._id,
        name: company.name,
        logo: company.logo,
        industry: company.industry,
        type: company.type,
        website: company.website,
        visitDate: company.visitDate,
        roles: company.roles || [],
        packageRange: company.packageRange || {},
        eligibilityCriteria: company.eligibilityCriteria || { minCGPA: 6.0, maxBacklogs: 0, branches: [] },
        description: company.description || '',
        applicantsCount: currentCount,
        hasApplied,
        application,
        isEligible: eligibility.isEligible,
        eligibilityChecks: eligibility.checks,
        // High-Concurrency Flash Drive Parameters
        isFlashDrive: isFlash,
        maxSlots,
        registeredCount: currentCount,
        slotsRemaining,
        isSlotFull,
        flashRegistrationStart: company.flashRegistrationStart,
        flashRegistrationEnd: company.flashRegistrationEnd,
      };
    });

    res.json({
      success: true,
      student: student ? {
        _id: student._id,
        name: student.name,
        rollNo: student.rollNo,
        branch: student.branch,
        cgpa: student.cgpa,
        backlogs: student.backlogs,
        resume: student.resume,
        isPlaced: student.isPlaced,
      } : null,
      totalDrives: drives.length,
      data: drives,
    });

  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── POST /api/applications/apply/:companyId — 1-click apply for a drive (with High-Concurrency Flash Engine)
router.post('/apply/:companyId', protect, async (req, res) => {
  try {
    const { companyId } = req.params;

    // 1. Rate Limiting (Token Bucket anti-bot throttle)
    const rateKey = req.user._id.toString();
    const rateCheck = flashLimiter.isAllowed(rateKey);
    if (!rateCheck.allowed) {
      return res.status(429).json({
        success: false,
        message: `Too many rapid requests. Rate limit exceeded. Please wait ${rateCheck.retryAfterSeconds}s before retrying.`,
        retryAfterSeconds: rateCheck.retryAfterSeconds,
      });
    }

    // 2. Idempotency Key validation
    const idempotencyKey = req.headers['x-idempotency-key'] || req.headers['idempotency-key'] || '';
    if (idempotencyKey) {
      const cached = idempotencyManager.get(`${rateKey}:${idempotencyKey}`);
      if (cached) {
        return res.status(200).json({
          ...cached,
          isIdempotentReplay: true,
        });
      }
    }

    const company = await Company.findById(companyId);
    if (!company) {
      return res.status(404).json({ success: false, message: 'Drive / Company not found' });
    }

    const student = await ensureStudentForUser(req.user);
    if (!student) {
      return res.status(400).json({
        success: false,
        message: 'No student record found. Only students can apply for placement drives.'
      });
    }

    // Check if already applied
    const existing = await DriveApplication.findOne({ company: company._id, student: student._id });
    if (existing) {
      return res.status(400).json({
        success: false,
        message: 'You have already registered for this drive',
        application: existing
      });
    }

    // Server-side eligibility validation
    const { isEligible, checks } = evaluateEligibility(student, company);
    if (!isEligible) {
      const failed = checks.filter(c => !c.passed).map(c => c.reason).join('; ');
      return res.status(400).json({
        success: false,
        message: `Eligibility requirements not met: ${failed}`
      });
    }

    // 3. Atomic Conditional Slot Reservation (guarantees zero race conditions)
    const slotReservation = await reserveDriveSlot(company._id);
    if (!slotReservation.success) {
      if ((slotReservation.status || 409) === 409) {
        recordFlashConflict();
      }
      return res.status(slotReservation.status || 409).json({
        success: false,
        message: slotReservation.message,
        isSlotFull: slotReservation.isSlotFull || false,
      });
    }

    // 4. Create application snapshot
    let application;
    try {
      application = await DriveApplication.create({
        company: company._id,
        student: student._id,
        user: req.user._id,
        status: 'applied',
        appliedAt: new Date(),
        resumeSnapshot: student.resume || '',
        cgpaSnapshot: student.cgpa,
        branchSnapshot: student.branch,
        backlogsSnapshot: student.backlogs,
        idempotencyKey: idempotencyKey || '',
      });
    } catch (createErr) {
      // Atomic Rollback of slot on DB creation error
      await releaseDriveSlot(company._id);
      throw createErr;
    }

    // Compute live applicant count & broadcast over WebSockets
    const totalCount = await DriveApplication.countDocuments({ company: company._id });
    const liveCount = Math.max(totalCount, slotReservation.registeredCount || 0);
    const liveSlotsRemaining = company.isFlashDrive && company.maxSlots > 0
      ? Math.max(0, company.maxSlots - liveCount)
      : slotReservation.slotsRemaining;
    const liveIsSlotFull = Boolean(company.isFlashDrive && company.maxSlots > 0 && liveCount >= company.maxSlots);

    const io = req.app.get('io');
    if (io) {
      emitNotification(io, req.user._id.toString(), {
        message: `Application submitted successfully for ${company.name} drive!`,
        type: 'drive',
        link: '/drives'
      });

      emitDriveTickerUpdate(io, {
        companyId: company._id,
        companyName: company.name,
        applicantsCount: liveCount,
        registeredCount: liveCount,
        maxSlots: company.maxSlots || 0,
        slotsRemaining: liveSlotsRemaining,
        isSlotFull: liveIsSlotFull,
        eventType: 'applied',
        studentBranch: student.branch,
        recentDeltaText: `${liveCount} ${liveCount === 1 ? 'student' : 'students'} applied just now`,
      });
    }

    const responsePayload = {
      success: true,
      message: `Successfully registered for ${company.name} placement drive!`,
      data: application,
      applicantsCount: liveCount,
      slotsRemaining: liveSlotsRemaining,
      registeredCount: liveCount,
      isFlashDrive: slotReservation.isFlashDrive,
    };

    if (idempotencyKey) {
      idempotencyManager.set(`${rateKey}:${idempotencyKey}`, responsePayload);
    }

    res.status(201).json(responsePayload);

  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── DELETE /api/applications/withdraw/:companyId — withdraw an application (releases reserved slot atomically)
router.delete('/withdraw/:companyId', protect, async (req, res) => {
  try {
    const { companyId } = req.params;
    const student = await ensureStudentForUser(req.user);

    if (!student) {
      return res.status(400).json({ success: false, message: 'Student profile required' });
    }

    const app = await DriveApplication.findOne({ company: companyId, student: student._id });
    if (!app) {
      return res.status(404).json({ success: false, message: 'Application not found' });
    }

    if (app.status !== 'applied') {
      return res.status(400).json({
        success: false,
        message: `Cannot withdraw application once status is ${app.status}`
      });
    }

    await DriveApplication.findByIdAndDelete(app._id);

    // Release slot atomically so other waiting students can claim it
    const updatedCompany = await releaseDriveSlot(companyId);
    const remainingTotal = await DriveApplication.countDocuments({ company: companyId });
    const companyDoc = updatedCompany || await Company.findById(companyId);
    const liveCount = Math.max(remainingTotal, companyDoc?.registeredCount || 0);
    const maxSlots = companyDoc?.maxSlots || 0;
    const isFlash = Boolean(companyDoc?.isFlashDrive);

    const io = req.app.get('io');
    if (io && companyDoc) {
      emitDriveTickerUpdate(io, {
        companyId: companyDoc._id,
        companyName: companyDoc.name,
        applicantsCount: liveCount,
        registeredCount: liveCount,
        maxSlots,
        slotsRemaining: isFlash && maxSlots > 0 ? Math.max(0, maxSlots - liveCount) : null,
        isSlotFull: Boolean(isFlash && maxSlots > 0 && liveCount >= maxSlots),
        eventType: 'withdrawn',
        studentBranch: student.branch,
        recentDeltaText: `Slot released · ${liveCount} active ${liveCount === 1 ? 'applicant' : 'applicants'}`,
      });
    }

    res.json({ success: true, message: 'Application withdrawn and slot released successfully', applicantsCount: liveCount });

  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── GET /api/applications/company/:companyId/applicants — get applicants for a drive (Admin only)
router.get('/company/:companyId/applicants', protect, async (req, res) => {
  try {
    const { companyId } = req.params;

    const company = await Company.findById(companyId);
    if (!company) {
      return res.status(404).json({ success: false, message: 'Company not found' });
    }

    const applications = await DriveApplication.find({ company: companyId })
      .populate('student')
      .sort({ appliedAt: -1 });

    const applicants = applications.map((app, index) => {
      const s = app.student || {};
      return {
        sNo: index + 1,
        applicationId: app._id,
        status: app.status,
        appliedAt: app.appliedAt,
        studentId: s._id,
        name: s.name || 'Unknown',
        rollNo: s.rollNo || '—',
        email: s.email || '—',
        phone: s.phone || '—',
        branch: s.branch || app.branchSnapshot || '—',
        batch: s.batch || '—',
        cgpa: s.cgpa != null ? s.cgpa : (app.cgpaSnapshot != null ? app.cgpaSnapshot : '—'),
        tenthPercent: s.tenthPercent ? `${s.tenthPercent}%` : '—',
        twelfthPercent: s.twelfthPercent ? `${s.twelfthPercent}%` : '—',
        backlogs: s.backlogs != null ? s.backlogs : (app.backlogsSnapshot != null ? app.backlogsSnapshot : 0),
        resume: s.resume || app.resumeSnapshot || '',
        linkedin: s.linkedin || '',
        github: s.github || '',
      };
    });

    res.json({
      success: true,
      company: {
        _id: company._id,
        name: company.name,
        roles: company.roles,
        visitDate: company.visitDate,
        packageRange: company.packageRange,
      },
      total: applicants.length,
      data: applicants,
    });

  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── GET /api/applications/my-applications — student's registered drives
router.get('/my-applications', protect, async (req, res) => {
  try {
    const student = await ensureStudentForUser(req.user);
    if (!student) {
      return res.json({ success: true, total: 0, data: [] });
    }

    const applications = await DriveApplication.find({ student: student._id })
      .populate('company')
      .sort({ appliedAt: -1 });

    res.json({
      success: true,
      total: applications.length,
      data: applications,
    });

  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── POST /api/applications/company/:companyId/shortlist — Admin pushes Round Shortlist & live Socket.IO alerts
router.post('/company/:companyId/shortlist', protect, adminOnly, async (req, res) => {
  try {
    const { companyId } = req.params;
    const { applicationIds = [], roundLabel = 'Round 2 — Technical Interview', details = '' } = req.body;

    const company = await Company.findById(companyId);
    if (!company) {
      return res.status(404).json({ success: false, message: 'Company drive not found' });
    }

    if (!Array.isArray(applicationIds) || applicationIds.length === 0) {
      return res.status(400).json({ success: false, message: 'Select at least one candidate to shortlist' });
    }

    const apps = await DriveApplication.find({
      _id: { $in: applicationIds },
      company: companyId,
    }).populate('student', 'name rollNo branch');

    if (apps.length === 0) {
      return res.status(404).json({ success: false, message: 'No matching applications found for this drive' });
    }

    await DriveApplication.updateMany(
      { _id: { $in: apps.map(a => a._id) } },
      { $set: { status: 'shortlisted', notes: roundLabel } }
    );

    const io = req.app.get('io');
    for (const app of apps) {
      if (app.user) {
        await emitRoundShortlistPush(io, {
          userId: app.user.toString(),
          companyId: company._id,
          companyName: company.name,
          roundLabel,
          details,
          status: 'shortlisted',
          link: '/drives',
        });
      }
    }

    if (io) {
      io.emit('drive:round_announced', {
        companyId: company._id.toString(),
        companyName: company.name,
        roundLabel,
        shortlistedCount: apps.length,
        timestamp: new Date().toISOString(),
      });
    }

    res.json({
      success: true,
      shortlistedCount: apps.length,
      message: `Shortlisted ${apps.length} student(s) for ${roundLabel} and pushed live alerts!`,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── PATCH /api/applications/:applicationId/status — Admin updates single applicant status with live Socket.IO push
router.patch('/:applicationId/status', protect, adminOnly, async (req, res) => {
  try {
    const { status, roundLabel = 'Next Round' } = req.body;
    const validStatuses = ['applied', 'shortlisted', 'in_progress', 'rejected', 'selected'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid application status' });
    }

    const app = await DriveApplication.findByIdAndUpdate(
      req.params.applicationId,
      { status, notes: status === 'shortlisted' ? roundLabel : undefined },
      { new: true }
    ).populate('company', 'name');

    if (!app) {
      return res.status(404).json({ success: false, message: 'Application not found' });
    }

    const io = req.app.get('io');
    if (io && app.user) {
      if (status === 'shortlisted') {
        await emitRoundShortlistPush(io, {
          userId: app.user.toString(),
          companyId: app.company?._id,
          companyName: app.company?.name || 'Campus Drive',
          roundLabel,
          status,
          link: '/drives',
        });
      } else {
        await emitNotification(io, app.user.toString(), {
          message: `Application update for ${app.company?.name || 'Drive'}: status changed to ${status.toUpperCase()}.`,
          type: 'drive',
          link: '/drives',
        });
      }
    }

    res.json({ success: true, data: app, message: `Updated status to ${status}` });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
module.exports.evaluateEligibility = evaluateEligibility;
