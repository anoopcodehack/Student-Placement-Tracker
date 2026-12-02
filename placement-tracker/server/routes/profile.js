const express = require('express');
const router = express.Router();
const User = require('../models/User');
const Student = require('../models/Student');
const Placement = require('../models/Placement');
const { ensureStudentForUser } = require('../utils/studentHelper');
const { protect } = require('../middleware/auth');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

// Ensure upload directories exist
const resumesDir = path.join(__dirname, '../uploads/resumes');
const profileDir = path.join(__dirname, '../uploads/profile');
if (!fs.existsSync(resumesDir)) fs.mkdirSync(resumesDir, { recursive: true });
if (!fs.existsSync(profileDir)) fs.mkdirSync(profileDir, { recursive: true });

// Multer config for resume upload
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, resumesDir),
  filename: (req, file, cb) => {
    cb(null, `resume_${req.user._id}_${Date.now()}${path.extname(file.originalname)}`);
  }
});
const upload = multer({ 
  storage,
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'application/pdf') cb(null, true);
    else cb(new Error('Only PDF allowed!'), false);
  },
  limits: { fileSize: 10 * 1024 * 1024 } // 10MB max
});

const imageStorage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, profileDir),
  filename: (req, file, cb) => {
    cb(null, `profile_${req.user._id}_${Date.now()}${path.extname(file.originalname).toLowerCase()}`);
  }
});
const uploadProfileImage = multer({
  storage: imageStorage,
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) cb(null, true);
    else cb(new Error('Only image files (PNG, JPG, WEBP) allowed!'), false);
  },
  limits: { fileSize: 5 * 1024 * 1024 } // 5MB max for modern photos
});

// GET /api/profile — get my profile
router.get('/', protect, async (req, res) => {
  try {
    let user = await User.findById(req.user._id).select('-password');
    let studentData = null;

    let placementCertificate = null;
    if (user.isStudent || (user.rollNo && user.rollNo.trim() !== '') || user.role === 'student') {
      const student = await ensureStudentForUser(user);
      if (student) {
        studentData = await Student.findById(student._id)
          .populate('placementDetails.company', 'name industry');
        placementCertificate = await Placement.findOne({ student: student._id, isVerified: true })
          .populate('student', 'name rollNo branch batch')
          .populate('company', 'name industry type')
          .sort({ verifiedAt: -1 })
          .lean();
      }
      user = await User.findById(req.user._id).select('-password');
    }

    res.json({ success: true, data: { user, student: studentData, placementCertificate } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PUT /api/profile — update basic info
router.put('/', protect, async (req, res) => {
  try {
    const { name, phone, linkedin, github } = req.body;
    const user = await User.findByIdAndUpdate(
      req.user._id,
      { name },
      { new: true }
    ).select('-password');

    // if student, update their profile too
    if (user.isStudent || user.role === 'student' || user.rollNo) {
      const student = await ensureStudentForUser(user);
      if (student) {
        await Student.findByIdAndUpdate(student._id, { phone, linkedin, github });
      }
    }
    res.json({ success: true, data: user });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/profile/resume — upload resume
router.post('/resume', protect, upload.single('resume'), async (req, res) => {
  try {
    if (!req.user.isStudent && req.user.role !== 'student' && !req.user.rollNo) {
      return res.status(400).json({ success: false, message: 'Resume upload is only allowed for student accounts' });
    }
    const student = await ensureStudentForUser(req.user);
    if (!student) {
      return res.status(400).json({ success: false, message: 'Could not link student profile' });
    }
    if (!req.file) return res.status(400).json({ success: false, message: 'No file uploaded' });
    const resumeUrl = `/uploads/resumes/${req.file.filename}`;
    await Student.findByIdAndUpdate(student._id, { resume: resumeUrl });
    res.json({ success: true, resumeUrl, message: 'Resume uploaded!' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/profile/avatar - upload profile image
router.post('/avatar', protect, (req, res) => {
  uploadProfileImage.single('avatar')(req, res, async (err) => {
    if (err) {
      return res.status(400).json({ success: false, message: err.message || 'Image upload failed' });
    }
    try {
      if (!req.file) return res.status(400).json({ success: false, message: 'No image uploaded' });
      const avatarUrl = `/uploads/profile/${req.file.filename}`;
      await User.findByIdAndUpdate(req.user._id, { profileImage: avatarUrl });
      res.json({ success: true, avatarUrl, message: 'Profile image updated!' });
    } catch (dbErr) {
      res.status(500).json({ success: false, message: dbErr.message });
    }
  });
});

// DELETE /api/profile/avatar - remove profile image
router.delete('/avatar', protect, async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('profileImage');
    if (user?.profileImage) {
      const imagePath = path.resolve(__dirname, '..', user.profileImage.replace(/^\/uploads[\\/]/, 'uploads/'));
      if (fs.existsSync(imagePath)) fs.unlinkSync(imagePath);
    }
    await User.findByIdAndUpdate(req.user._id, { profileImage: '' });
    res.json({ success: true, message: 'Profile image removed' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PUT /api/profile/change-password
router.put('/change-password', protect, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const user = await User.findById(req.user._id);
    const isMatch = await user.matchPassword(currentPassword);
    if (!isMatch) return res.status(400).json({ success: false, message: 'Current password is wrong' });
    user.password = newPassword;
    await user.save();
    res.json({ success: true, message: 'Password changed!' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;