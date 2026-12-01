const mongoose = require('mongoose');

const copilotAnalysisSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true,
  },
  company: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Company',
    default: null,
  },
  companyName: {
    type: String,
    required: true,
    trim: true,
  },
  role: {
    type: String,
    default: 'Software Engineer',
    trim: true,
  },
  semanticScore: {
    type: Number,
    required: true,
    min: 0,
    max: 100,
  },
  vectorSimilarityRaw: {
    type: Number,
    default: 0,
  },
  embeddingEngine: {
    type: String,
    default: 'Semantic Concept Vectorizer',
  },
  matchLevel: {
    type: String,
    enum: ['Strong Fit', 'Good Alignment', 'Moderate Gap', 'Critical Gap'],
    default: 'Moderate Gap',
  },
  summary: {
    type: String,
    default: '',
  },
  matchedSkills: [{ type: String }],
  skillGaps: [{
    requiredSkill: String,
    resumeAlternative: String,
    gapSeverity: String,
    explanation: String,
    topConcepts: [String],
  }],
  targetedActionPlan: [{
    step: Number,
    priority: String,
    title: String,
    action: String,
    estimatedTime: String,
  }],
  practiceQuestions: [{
    type: { type: String },
    title: String,
    difficulty: String,
    question: String,
    whyAsked: String,
    keyApproach: String,
    hints: [String],
    retrievedFrom: String,
  }],
  retrievedSources: [{
    docId: String,
    title: String,
    sourceType: String,
    companyName: String,
    similarityScore: Number,
    snippet: String,
  }],
  chunkMatches: [{
    section: String,
    similarity: Number,
    snippet: String,
  }],
}, { timestamps: true });

module.exports = mongoose.model('CopilotAnalysis', copilotAnalysisSchema);
