const express = require('express');
const router = express.Router();
const Student = require('../models/Student');
const AuditLog = require('../models/AuditLog');
const { protect, adminOnly } = require('../middleware/auth');
const { parseBranchAndBatch } = require('../utils/studentHelper');
const { escapeRegex, recordBulkImport } = require('../utils/telemetry');

const VALID_BRANCHES = ['CSE', 'ECE', 'EEE', 'ME', 'CE', 'IT', 'AIDS', 'AIML', 'CSD', 'Other'];

// GET /api/students - get all with filters
router.get('/', protect, async (req, res) => {
  try {
    const { branch, batch, isPlaced, search, page = 1, limit = 20 } = req.query;
    const query = {};
    if (branch) query.branch = branch;
    if (batch) query.batch = parseInt(batch);
    if (isPlaced !== undefined) query.isPlaced = isPlaced === 'true';
    if (search && String(search).trim()) {
      const safeSearch = escapeRegex(String(search).trim());
      query.$or = [
        { name: { $regex: safeSearch, $options: 'i' } },
        { rollNo: { $regex: safeSearch, $options: 'i' } },
        { email: { $regex: safeSearch, $options: 'i' } },
      ];
    }
    const skip = (parseInt(page) - 1) * parseInt(limit);
    const [students, total] = await Promise.all([
      Student.find(query).populate('placementDetails.company', 'name industry').sort({ createdAt: -1 }).skip(skip).limit(parseInt(limit)),
      Student.countDocuments(query)
    ]);
    res.json({ success: true, data: students, total, page: parseInt(page), pages: Math.ceil(total / limit) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/students/:id
router.get('/:id', protect, async (req, res) => {
  try {
    const student = await Student.findById(req.params.id).populate('placementDetails.company');
    if (!student) return res.status(404).json({ success: false, message: 'Student not found' });
    res.json({ success: true, data: student });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/students/bulk - Admin bulk student onboarding (CSV / Excel rows)
router.post('/bulk', protect, adminOnly, async (req, res) => {
  try {
    const rows = Array.isArray(req.body?.students) ? req.body.students : [];
    if (rows.length === 0) {
      return res.status(400).json({ success: false, message: 'No student rows supplied.' });
    }
    if (rows.length > 1000) {
      return res.status(400).json({ success: false, message: 'Maximum 1000 rows per batch import.' });
    }

    let createdCount = 0;
    let updatedCount = 0;
    const errors = [];

    for (let i = 0; i < rows.length; i++) {
      const raw = rows[i] || {};
      const rollNo = String(raw.rollNo || raw.usn || '').trim().toUpperCase();
      const name = String(raw.name || '').trim();
      const email = String(raw.email || '').trim().toLowerCase();

      if (!rollNo || !name || !email) {
        errors.push({ row: i + 1, rollNo: rollNo || 'MISSING', reason: 'Name, rollNo, and email are required.' });
        continue;
      }

      const inferred = parseBranchAndBatch(rollNo);
      const rawBranch = String(raw.branch || inferred.branch || 'Other').trim().toUpperCase();
      const branch = VALID_BRANCHES.includes(rawBranch) ? rawBranch : 'Other';
      const parsedBatch = parseInt(raw.batch, 10) || inferred.batch || new Date().getFullYear() + 1;
      const cgpaNum = raw.cgpa !== undefined && raw.cgpa !== '' ? parseFloat(raw.cgpa) : undefined;
      const backlogsNum = raw.backlogs !== undefined && raw.backlogs !== '' ? parseInt(raw.backlogs, 10) : 0;

      const docData = {
        name,
        rollNo,
        email,
        branch,
        batch: parsedBatch,
        phone: raw.phone ? String(raw.phone).trim() : '',
        backlogs: Number.isFinite(backlogsNum) && backlogsNum >= 0 ? backlogsNum : 0,
      };
      if (Number.isFinite(cgpaNum) && cgpaNum >= 0 && cgpaNum <= 10) {
        docData.cgpa = cgpaNum;
      }
      if (Array.isArray(raw.skills)) {
        docData.skills = raw.skills.map(s => String(s).trim()).filter(Boolean);
      } else if (typeof raw.skills === 'string' && raw.skills.trim()) {
        docData.skills = raw.skills.split(/[,;|]/).map(s => s.trim()).filter(Boolean);
      }

      try {
        const existing = await Student.findOne({ rollNo });
        if (existing) {
          await Student.findByIdAndUpdate(existing._id, docData, { runValidators: true });
          updatedCount += 1;
        } else {
          await Student.create(docData);
          createdCount += 1;
        }
      } catch (rowErr) {
        errors.push({ row: i + 1, rollNo, reason: rowErr.message });
      }
    }

    recordBulkImport(createdCount + updatedCount);
    await AuditLog.create({
      action: 'BULK_STUDENT_IMPORT',
      actorId: req.user._id,
      actorRole: req.user.role,
      actorLabel: req.user.name || req.user.email,
      resourceType: 'Student',
      metadata: {
        totalSubmitted: rows.length,
        createdCount,
        updatedCount,
        errorCount: errors.length,
      },
      requestId: req.requestId || '',
      ipAddress: req.ip || '',
    });

    res.json({
      success: true,
      message: `Bulk import complete: ${createdCount} added, ${updatedCount} updated${errors.length ? `, ${errors.length} skipped` : ''}.`,
      data: {
        totalSubmitted: rows.length,
        createdCount,
        updatedCount,
        errorCount: errors.length,
        errors: errors.slice(0, 25),
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/students
router.post('/', protect, adminOnly, async (req, res) => {
  try {
    const student = await Student.create(req.body);
    res.status(201).json({ success: true, data: student });
  } catch (err) {
    if (err.code === 11000) {
      const field = Object.keys(err.keyValue)[0];
      return res.status(400).json({ success: false, message: `${field} already exists` });
    }
    res.status(400).json({ success: false, message: err.message });
  }
});

// PUT /api/students/:id
router.put('/:id', protect, adminOnly, async (req, res) => {
  try {
    const student = await Student.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!student) return res.status(404).json({ success: false, message: 'Student not found' });
    res.json({ success: true, data: student });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// DELETE /api/students/:id
router.delete('/:id', protect, adminOnly, async (req, res) => {
  try {
    const student = await Student.findByIdAndDelete(req.params.id);
    if (!student) return res.status(404).json({ success: false, message: 'Student not found' });
    res.json({ success: true, message: 'Student deleted' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
