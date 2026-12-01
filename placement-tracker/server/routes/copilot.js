const express = require('express');
const router = express.Router();
const multer = require('multer');
const fs = require('fs');
const path = require('path');
const { GoogleGenerativeAI } = require('@google/generative-ai');

const { protect } = require('../middleware/auth');
const Company = require('../models/Company');
const Student = require('../models/Student');
const PrepQuestion = require('../models/PrepQuestion');
const Interview = require('../models/Interview');
const VectorKnowledge = require('../models/VectorKnowledge');
const CopilotAnalysis = require('../models/CopilotAnalysis');
const { ensureStudentForUser } = require('../utils/studentHelper');
const { extractPdfText } = require('../utils/pdfExtractor');
const {
  syncKnowledgeBaseToMongo,
  runRagCopilotAnalysis,
  DEFAULT_RAG_KNOWLEDGE,
} = require('../utils/ragEngine');

const upload = multer({
  storage: multer.memoryStorage(),
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'application/pdf') cb(null, true);
    else cb(new Error('Only PDF files are allowed for resume analysis'), false);
  },
  limits: { fileSize: 5 * 1024 * 1024 },
});

const getGenAI = () => (process.env.GEMINI_API_KEY ? new GoogleGenerativeAI(process.env.GEMINI_API_KEY) : null);

/**
 * GET /api/copilot/companies
 * Lists all active drives/companies along with their JD text and saved student resume info.
 */
router.get('/companies', protect, async (req, res) => {
  try {
    const companies = await Company.find({})
      .select('name industry type roles packageRange description jobDescription eligibilityCriteria visitDate isFlashDrive maxSlots registeredCount')
      .sort({ visitDate: -1, name: 1 })
      .lean();

    let savedResume = '';
    if (req.user.isStudent || req.user.role === 'student' || req.user.rollNo) {
      const student = await ensureStudentForUser(req.user);
      if (student?.resume) savedResume = student.resume;
    }

    const formatted = companies.map(c => ({
      ...c,
      effectiveJD: (c.jobDescription && c.jobDescription.trim())
        ? c.jobDescription
        : `${c.name} is hiring for ${(c.roles || ['Software Engineer']).join(', ')} (${c.industry} - ${c.type}). ${c.description || 'Strong problem solving, DSA, System Design, databases, and cloud backend fundamentals required.'}`,
    }));

    res.json({
      success: true,
      data: formatted,
      savedResume,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/**
 * GET /api/copilot/knowledge-stats
 * Returns live telemetry on the MongoDB VectorKnowledge collection.
 */
router.get('/knowledge-stats', protect, async (req, res) => {
  try {
    const totalVectors = await VectorKnowledge.countDocuments();
    const bySource = await VectorKnowledge.aggregate([
      { $group: { _id: '$sourceType', count: { $sum: 1 } } },
    ]);
    const sampleDoc = await VectorKnowledge.findOne().select('embeddingModel dimensions').lean();

    res.json({
      success: true,
      data: {
        totalVectors,
        bySource,
        embeddingModel: sampleDoc?.embeddingModel || (process.env.GEMINI_API_KEY ? 'gemini-text-embedding-004' : 'local-semantic-hash-v1'),
        dimensions: sampleDoc?.dimensions || 128,
        defaultGuidesCount: DEFAULT_RAG_KNOWLEDGE.length,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/**
 * POST /api/copilot/index-kb
 * Indexes/syncs all Company JDs, PrepQuestions, Interview Experiences, and Concept Guides into MongoDB VectorKnowledge.
 */
router.post('/index-kb', protect, async (req, res) => {
  try {
    const genAI = getGenAI();
    const stats = await syncKnowledgeBaseToMongo({
      Company,
      PrepQuestion,
      Interview,
      VectorKnowledge,
      genAI,
    });
    res.json({
      success: true,
      message: `Indexed ${stats.indexedCount} knowledge vectors in MongoDB`,
      data: stats,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/**
 * GET /api/copilot/history
 * Fetches recent RAG JD Gap analyses saved by the logged-in user.
 */
router.get('/history', protect, async (req, res) => {
  try {
    const history = await CopilotAnalysis.find({ user: req.user._id })
      .sort({ createdAt: -1 })
      .limit(10)
      .lean();
    res.json({ success: true, data: history });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/**
 * POST /api/copilot/analyze
 * Runs end-to-end RAG JD Gap Analysis using either:
 *  - Uploaded resume PDF (multipart field `resume`), OR
 *  - Student's saved profile resume PDF (`useSavedResume=true`), OR
 *  - Pasted `resumeText`
 */
router.post('/analyze', protect, (req, res) => {
  upload.single('resume')(req, res, async (uploadErr) => {
    if (uploadErr) {
      return res.status(400).json({ success: false, message: uploadErr.message });
    }

    try {
      const { companyId, companyName: bodyCompanyName, role: bodyRole, jobDescription: bodyJD, resumeText: bodyResumeText, useSavedResume } = req.body;

      let companyDoc = null;
      if (companyId) {
        companyDoc = await Company.findById(companyId).lean();
      }

      const companyName = (bodyCompanyName || companyDoc?.name || 'Target Company').trim();
      const role = (bodyRole || (companyDoc?.roles && companyDoc.roles[0]) || 'Software Engineer').trim();
      const jobDescription = (
        (bodyJD && bodyJD.trim()) ||
        (companyDoc?.jobDescription && companyDoc.jobDescription.trim()) ||
        (companyDoc ? `${companyDoc.name} (${companyDoc.roles?.join(', ') || role}): ${companyDoc.description || ''}` : '')
      ).trim();

      if (!jobDescription) {
        return res.status(400).json({ success: false, message: 'Please provide or select a Job Description (JD).' });
      }

      let extractedResumeText = (bodyResumeText || '').trim();

      if (req.file?.buffer) {
        extractedResumeText = (await extractPdfText(req.file.buffer)).trim();
      } else if (!extractedResumeText && (useSavedResume === 'true' || useSavedResume === true)) {
        const student = await ensureStudentForUser(req.user);
        if (student?.resume) {
          const cleanRel = student.resume.replace(/^\/uploads[\\/]/, 'uploads/');
          const absPath = path.resolve(__dirname, '..', cleanRel);
          if (fs.existsSync(absPath)) {
            const buffer = fs.readFileSync(absPath);
            extractedResumeText = (await extractPdfText(buffer)).trim();
          }
        }
      }

      if (!extractedResumeText || extractedResumeText.length < 20) {
        return res.status(400).json({
          success: false,
          message: 'Please upload a Resume PDF or paste your resume skills & project text.',
        });
      }

      const genAI = getGenAI();
      const analysis = await runRagCopilotAnalysis({
        resumeText: extractedResumeText,
        jobDescription,
        companyName,
        role,
        models: { Company, PrepQuestion, Interview, VectorKnowledge },
        genAI,
      });

      const savedRecord = await CopilotAnalysis.create({
        user: req.user._id,
        company: companyDoc?._id || null,
        companyName: analysis.companyName,
        role: analysis.role,
        semanticScore: analysis.semanticScore,
        vectorSimilarityRaw: analysis.vectorSimilarityRaw,
        embeddingEngine: analysis.embeddingEngine,
        matchLevel: analysis.matchLevel,
        summary: analysis.summary,
        matchedSkills: analysis.matchedSkills,
        skillGaps: analysis.skillGaps,
        targetedActionPlan: analysis.targetedActionPlan,
        practiceQuestions: analysis.practiceQuestions,
        retrievedSources: analysis.retrievedSources,
        chunkMatches: analysis.chunkMatches,
      });

      res.json({
        success: true,
        data: {
          ...analysis,
          _id: savedRecord._id,
          createdAt: savedRecord.createdAt,
        },
      });
    } catch (err) {
      console.error('RAG Copilot Error:', err.message);
      res.status(500).json({ success: false, message: 'RAG Copilot analysis failed: ' + err.message });
    }
  });
});

module.exports = router;
