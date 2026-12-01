const mongoose = require('mongoose');

const vectorKnowledgeSchema = new mongoose.Schema({
  docId: {
    type: String,
    required: true,
    unique: true,
    trim: true,
  },
  sourceType: {
    type: String,
    enum: ['company_jd', 'prep_question', 'interview_exp', 'concept_guide'],
    required: true,
    index: true,
  },
  companyName: {
    type: String,
    trim: true,
    default: 'General',
    index: true,
  },
  title: {
    type: String,
    required: true,
    trim: true,
  },
  content: {
    type: String,
    required: true,
  },
  tags: [{
    type: String,
    trim: true,
  }],
  metadata: {
    round: { type: String, default: '' },
    topic: { type: String, default: '' },
    difficulty: { type: String, default: '' },
    role: { type: String, default: '' },
  },
  embedding: {
    type: [Number],
    required: true,
  },
  embeddingModel: {
    type: String,
    default: 'local-semantic-hash-v1',
  },
  dimensions: {
    type: Number,
    default: 128,
  },
}, { timestamps: true });

vectorKnowledgeSchema.index({ sourceType: 1, companyName: 1 });

module.exports = mongoose.model('VectorKnowledge', vectorKnowledgeSchema);
