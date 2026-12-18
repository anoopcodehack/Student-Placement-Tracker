const express = require('express');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const router = express.Router();

const Company = require('../models/Company');
const DriveApplication = require('../models/DriveApplication');
const AuditLog = require('../models/AuditLog');
const { protect, adminOnly } = require('../middleware/auth');
const { emitRoundShortlistPush } = require('../socket/socketHandler');
const { recordHrShortlist } = require('../utils/telemetry');

const VALID_HR_STATUSES = ['shortlisted', 'in_progress', 'selected'];

function getHrSecret() {
  return process.env.HR_PORTAL_SECRET || process.env.JWT_SECRET || 'fallback_secret';
}

function parseRollNoInput(rawInput) {
  if (Array.isArray(rawInput)) {
    return Array.from(
      new Set(
        rawInput
          .map(v => String(v || '').trim().toUpperCase())
          .filter(Boolean)
      )
    );
  }
  return Array.from(
    new Set(
      String(rawInput || '')
        .split(/[\s,;|\n\r]+/)
        .map(v => v.trim().toUpperCase())
        .filter(Boolean)
    )
  );
}

function verifyHrMagicToken(token) {
  if (!token || typeof token !== 'string') {
    throw new Error('Missing HR authorization token.');
  }
  const decoded = jwt.verify(token, getHrSecret(), { algorithms: ['HS256'] });
  if (!decoded || decoded.scope !== 'hr_shortlist' || !decoded.companyId) {
    throw new Error('Invalid capability scope for HR Shortlist Portal.');
  }
  return decoded;
}

// POST /api/hr-portal/generate-link - Admin creates an expiring, single-drive-scoped HR magic link
router.post('/generate-link', protect, adminOnly, async (req, res) => {
  try {
    const { companyId, roundLabel = 'Round 2 — Technical Interview', defaultDetails = '', expiresInHours = 24 } = req.body || {};
    if (!companyId) {
      return res.status(400).json({ success: false, message: 'companyId is required.' });
    }

    const company = await Company.findById(companyId).select('name industry visitDate roles').lean();
    if (!company) {
      return res.status(404).json({ success: false, message: 'Company drive not found.' });
    }

    const hours = Math.min(168, Math.max(1, parseInt(expiresInHours, 10) || 24));
    const jti = crypto.randomUUID();
    const token = jwt.sign(
      {
        scope: 'hr_shortlist',
        companyId: company._id.toString(),
        companyName: company.name,
        roundLabel: String(roundLabel).trim() || 'Round 2 — Technical Interview',
        defaultDetails: String(defaultDetails || '').trim(),
        jti,
      },
      getHrSecret(),
      { algorithm: 'HS256', expiresIn: `${hours}h` }
    );

    const expiresAt = new Date(Date.now() + hours * 3600 * 1000).toISOString();

    await AuditLog.create({
      action: 'HR_MAGIC_LINK_MINTED',
      actorId: req.user._id,
      actorRole: req.user.role,
      actorLabel: req.user.name || req.user.email,
      resourceType: 'CompanyDrive',
      resourceId: company._id.toString(),
      metadata: {
        jti,
        companyName: company.name,
        roundLabel,
        expiresInHours: hours,
      },
      requestId: req.requestId || '',
      ipAddress: req.ip || '',
    });

    res.status(201).json({
      success: true,
      data: {
        token,
        sharePath: `/hr-shortlist/${token}`,
        companyId: company._id,
        companyName: company.name,
        roundLabel,
        expiresInHours: hours,
        expiresAt,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/hr-portal/session/:token - Capability-token gated HR view (redacts personal email/phone PII)
router.get('/session/:token', async (req, res) => {
  try {
    const decoded = verifyHrMagicToken(req.params.token);
    const company = await Company.findById(decoded.companyId)
      .select('name industry type roles packageRange visitDate')
      .lean();

    if (!company) {
      return res.status(404).json({ success: false, message: 'Associated company drive no longer exists.' });
    }

    const applications = await DriveApplication.find({ company: company._id })
      .populate('student', 'name rollNo branch batch cgpa backlogs')
      .sort({ appliedAt: -1 })
      .lean();

    const applicants = applications
      .filter(a => a.student)
      .map(a => ({
        applicationId: a._id,
        rollNo: a.student.rollNo,
        name: a.student.name,
        branch: a.student.branch,
        batch: a.student.batch,
        cgpa: a.cgpaSnapshot ?? a.student.cgpa,
        backlogs: a.backlogsSnapshot ?? a.student.backlogs ?? 0,
        status: a.status,
        appliedAt: a.appliedAt,
      }));

    res.json({
      success: true,
      data: {
        company,
        roundLabel: decoded.roundLabel,
        defaultDetails: decoded.defaultDetails,
        expiresAt: decoded.exp ? new Date(decoded.exp * 1000).toISOString() : null,
        totalApplicants: applicants.length,
        applicants,
      },
    });
  } catch (err) {
    const status = err.name === 'TokenExpiredError' || err.name === 'JsonWebTokenError' || err.message.includes('Invalid') ? 401 : 500;
    res.status(status).json({ success: false, message: err.message || 'Invalid or expired HR portal link.' });
  }
});

// POST /api/hr-portal/shortlist/:token - External HR uploads shortlisted roll numbers -> instant WebSocket push + AuditLog
router.post('/shortlist/:token', async (req, res) => {
  try {
    const decoded = verifyHrMagicToken(req.params.token);
    const {
      rollNos: rawRollNos,
      roundLabel: bodyRound,
      details: bodyDetails,
      updateStatus = 'shortlisted',
    } = req.body || {};

    const parsedRollNos = parseRollNoInput(rawRollNos);
    if (parsedRollNos.length === 0) {
      return res.status(400).json({ success: false, message: 'Provide at least one student Roll Number / USN.' });
    }

    const company = await Company.findById(decoded.companyId).select('name').lean();
    if (!company) {
      return res.status(404).json({ success: false, message: 'Company drive not found.' });
    }

    const nextStatus = VALID_HR_STATUSES.includes(updateStatus) ? updateStatus : 'shortlisted';
    const roundLabel = String(bodyRound || decoded.roundLabel || 'Round 2 — Technical Interview').trim();
    const details = String(bodyDetails ?? decoded.defaultDetails ?? '').trim();

    const applications = await DriveApplication.find({ company: company._id })
      .populate('student', 'name rollNo branch cgpa');

    const rollSet = new Set(parsedRollNos);
    const matchedRollSet = new Set();
    const matchedCandidates = [];
    const io = req.app.get('io');
    let pushDeliveredCount = 0;

    for (const appDoc of applications) {
      const stuRoll = String(appDoc.student?.rollNo || '').trim().toUpperCase();
      if (!stuRoll || !rollSet.has(stuRoll)) continue;

      matchedRollSet.add(stuRoll);
      appDoc.status = nextStatus;
      appDoc.notes = `${roundLabel}${details ? ` (${details})` : ''}`;
      await appDoc.save();

      if (appDoc.user) {
        await emitRoundShortlistPush(io, {
          userId: appDoc.user.toString(),
          companyId: company._id.toString(),
          companyName: company.name,
          roundLabel,
          details,
        });
        pushDeliveredCount += 1;
      }

      matchedCandidates.push({
        rollNo: stuRoll,
        name: appDoc.student?.name,
        branch: appDoc.student?.branch,
        status: nextStatus,
      });
    }

    const unmatchedRollNos = parsedRollNos.filter(r => !matchedRollSet.has(r));
    recordHrShortlist();

    await AuditLog.create({
      action: 'HR_MAGIC_LINK_SHORTLIST',
      actorRole: 'external_hr',
      actorLabel: `${company.name} Recruiter Portal`,
      resourceType: 'CompanyDrive',
      resourceId: company._id.toString(),
      metadata: {
        jti: decoded.jti || '',
        companyName: company.name,
        roundLabel,
        nextStatus,
        submittedCount: parsedRollNos.length,
        matchedCount: matchedCandidates.length,
        unmatchedCount: unmatchedRollNos.length,
      },
      requestId: req.requestId || '',
      ipAddress: req.ip || '',
    });

    res.json({
      success: true,
      message: `Shortlisted ${matchedCandidates.length} applicant(s) and pushed live notifications to ${pushDeliveredCount} student(s).`,
      data: {
        companyName: company.name,
        roundLabel,
        statusApplied: nextStatus,
        totalSubmitted: parsedRollNos.length,
        matchedCount: matchedCandidates.length,
        matchedCandidates,
        unmatchedRollNos,
        pushDeliveredCount,
      },
    });
  } catch (err) {
    const status = err.name === 'TokenExpiredError' || err.name === 'JsonWebTokenError' || err.message.includes('Invalid') ? 401 : 500;
    res.status(status).json({ success: false, message: err.message || 'HR shortlist submission failed.' });
  }
});

// GET /api/hr-portal/audit-logs - Admin immutable compliance audit trail
router.get('/audit-logs', protect, adminOnly, async (req, res) => {
  try {
    const { resourceId, action, limit = 40 } = req.query;
    const query = {};
    if (resourceId) query.resourceId = String(resourceId).trim();
    if (action) query.action = String(action).trim();

    const logs = await AuditLog.find(query)
      .sort({ createdAt: -1 })
      .limit(Math.min(100, Math.max(1, parseInt(limit, 10) || 40)))
      .lean();

    res.json({ success: true, data: logs });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
module.exports.parseRollNoInput = parseRollNoInput;
module.exports.verifyHrMagicToken = verifyHrMagicToken;
