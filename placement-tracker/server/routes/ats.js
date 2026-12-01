const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const multer = require('multer');
const { extractPdfText } = require('../utils/pdfExtractor');
const { generateJsonWithGemini } = require('../utils/geminiClient');
const { runRagCopilotAnalysis } = require('../utils/ragEngine');

const upload = multer({ storage: multer.memoryStorage() });

router.post('/', protect, upload.single('resume'), async (req, res) => {
  try {
    const { jobDescription } = req.body;

    if (!req.file) return res.status(400).json({ success: false, message: 'Resume PDF required' });
    if (!jobDescription) return res.status(400).json({ success: false, message: 'Job description required' });

    const resumeText = await extractPdfText(req.file.buffer);

    const prompt = `
You are an ATS (Applicant Tracking System) expert. Analyze this resume against the job description.

RESUME:
${resumeText}

JOB DESCRIPTION:
${jobDescription}

Respond ONLY with a valid JSON object in this exact format, no extra text:
{
  "matchScore": <number 0-100>,
  "matchLevel": "<Excellent|Good|Average|Poor>",
  "matchedKeywords": ["keyword1", "keyword2"],
  "missingKeywords": ["keyword1", "keyword2"],
  "strengths": ["strength1", "strength2", "strength3"],
  "improvements": ["improvement1", "improvement2", "improvement3"],
  "summary": "<2 sentence overall assessment>"
}
`;

    let analysis = await generateJsonWithGemini(prompt);

    if (!analysis || typeof analysis.matchScore !== 'number') {
      const ragFallback = await runRagCopilotAnalysis({
        resumeText,
        jobDescription,
        companyName: 'Target Role',
        role: 'Candidate',
      });

      const score = ragFallback.semanticScore;
      const matchLevel =
        score >= 80 ? 'Excellent' :
        score >= 60 ? 'Good' :
        score >= 42 ? 'Average' : 'Poor';

      analysis = {
        matchScore: score,
        matchLevel,
        matchedKeywords: ragFallback.matchedSkills,
        missingKeywords: ragFallback.skillGaps.map(g => g.requiredSkill),
        strengths: ragFallback.matchedSkills.length > 0
          ? ragFallback.matchedSkills.slice(0, 3).map(s => `Demonstrated relevant experience with ${s}`)
          : ['Resume structure parsed cleanly for ATS screening'],
        improvements: ragFallback.targetedActionPlan.slice(0, 3).map(p => `${p.title}: ${p.action}`),
        summary: ragFallback.summary,
      };
    }

    res.json({ success: true, data: analysis });
  } catch (err) {
    console.error('ATS Error:', err.message);
    res.status(500).json({ success: false, message: 'ATS analysis failed: ' + err.message });
  }
});

module.exports = router;
