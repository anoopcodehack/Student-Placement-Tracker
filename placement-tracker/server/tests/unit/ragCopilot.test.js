const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const {
  LOCAL_EMBEDDING_DIMS,
  DEFAULT_RAG_KNOWLEDGE,
  chunkText,
  computeLocalSemanticEmbedding,
  cosineSimilarity,
  buildAtlasVectorSearchPipeline,
  retrieveRelevantChunks,
  detectTechnicalSkillGaps,
  runRagCopilotAnalysis,
} = require('../../utils/ragEngine');

describe('RAG Placement Copilot & Vector Engine - Unit Tests', () => {
  describe('Semantic Chunking', () => {
    test('splits resume into named sections cleanly', () => {
      const resume = `SUMMARY\nFinal year CSE student.\n\nSKILLS\nMySQL, Node.js, React, Java\n\nPROJECTS\nBuilt an e-commerce backend with REST APIs.`;
      const chunks = chunkText(resume);
      assert.ok(chunks.length >= 3);
      assert.equal(chunks[0].section, 'SUMMARY');
      assert.equal(chunks[1].section, 'SKILLS');
      assert.equal(chunks[2].section, 'PROJECTS');
    });

    test('splits oversized text blocks with overlap windows', () => {
      const longText = 'Distributed systems architecture scaling '.repeat(30);
      const chunks = chunkText(longText, 200, 40);
      assert.ok(chunks.length >= 4);
      assert.ok(chunks.every(c => c.text.length <= 200));
    });
  });

  describe('Vector Embeddings & Cosine Similarity', () => {
    test('produces L2-normalized dense vector of expected dimensionality', () => {
      const vec = computeLocalSemanticEmbedding('AWS DynamoDB Redis Distributed Caching System Design');
      assert.equal(vec.length, LOCAL_EMBEDDING_DIMS);
      const norm = Math.sqrt(vec.reduce((s, v) => s + v * v, 0));
      assert.ok(Math.abs(norm - 1.0) < 0.01, `Expected unit norm ~1.0, got ${norm}`);
    });

    test('ranks semantically related engineering docs higher than unrelated text', () => {
      const jdVec = computeLocalSemanticEmbedding('Requires Amazon DynamoDB NoSQL partitioning and Redis distributed caching');
      const relevantVec = computeLocalSemanticEmbedding('DynamoDB GSI single-table design and ElastiCache Redis write-through caching');
      const unrelatedVec = computeLocalSemanticEmbedding('Civil engineering surveying concrete strength structural drafting');

      const simHigh = cosineSimilarity(jdVec, relevantVec);
      const simLow = cosineSimilarity(jdVec, unrelatedVec);
      assert.ok(simHigh > simLow, `Expected relevant sim (${simHigh}) > unrelated sim (${simLow})`);
    });

    test('returns 0 safely on empty or mismatched vector dimensions', () => {
      assert.equal(cosineSimilarity([], [1, 2]), 0);
      assert.equal(cosineSimilarity([1, 0], [1, 0, 0]), 0);
    });
  });

  describe('MongoDB Vector Retrieval & Atlas Pipeline', () => {
    test('builds valid MongoDB $vectorSearch aggregation pipeline', () => {
      const pipeline = buildAtlasVectorSearchPipeline([0.1, 0.2, 0.3], 5, 30, 'Amazon');
      assert.equal(pipeline.length, 2);
      assert.equal(pipeline[0].$vectorSearch.index, 'vector_index');
      assert.equal(pipeline[0].$vectorSearch.limit, 5);
      assert.deepEqual(pipeline[0].$vectorSearch.filter, { companyName: { $in: ['Amazon', 'General'] } });
    });

    test('retrieves company-matched top-K chunks from vector store', async () => {
      const docs = DEFAULT_RAG_KNOWLEDGE.map(d => ({
        ...d,
        embedding: computeLocalSemanticEmbedding(`${d.title}. ${d.content}`),
      }));

      const retrieved = await retrieveRelevantChunks({
        queryText: 'Amazon DynamoDB distributed caching Redis ElastiCache',
        companyName: 'Amazon',
        topK: 3,
        docs,
      });

      assert.equal(retrieved.length, 3);
      assert.equal(retrieved[0].companyName, 'Amazon');
      assert.ok(retrieved[0].similarityScore > 0.3);
    });
  });

  describe('JD Skill Gap Analysis & Action Plan Generation', () => {
    test('detects missing DynamoDB & Redis when resume only shows MySQL', () => {
      const resume = 'Backend engineer experienced in Node.js, Express, MySQL, React, JavaScript, REST APIs.';
      const jd = 'Amazon AWS SDE requires DynamoDB single-table modeling, Distributed Caching with Redis, and System Design.';

      const { matchedSkills, skillGaps } = detectTechnicalSkillGaps(resume, jd, 'Amazon AWS');
      const missingNames = skillGaps.map(g => g.requiredSkill);

      assert.ok(missingNames.includes('DynamoDB'), 'Should detect DynamoDB gap');
      assert.ok(missingNames.includes('Distributed Caching (Redis)'), 'Should detect Distributed Caching gap');

      const dynamoGap = skillGaps.find(g => g.requiredSkill === 'DynamoDB');
      assert.ok(dynamoGap.resumeAlternative.includes('MYSQL'), 'Should reference MySQL found in resume');
      assert.equal(dynamoGap.topConcepts.length, 3, 'Should supply top 3 Round 1 concepts');
      assert.ok(Array.isArray(matchedSkills));
    });

    test('executes full end-to-end RAG Copilot pipeline returning 5 practice questions & action plan', async () => {
      const resumeText = `SUMMARY\nCSE student\nSKILLS\nJava, MySQL, Node.js, React\nPROJECTS\nBuilt a Student Tracker using MySQL and Express.`;
      const jd = `Amazon Web Services SDE-1 requires DynamoDB, Redis Distributed Caching, Kafka streaming, and System Design.`;

      const result = await runRagCopilotAnalysis({
        resumeText,
        jobDescription: jd,
        companyName: 'Amazon AWS',
        role: 'SDE-1',
        models: {},
        genAI: null,
      });

      assert.ok(result.semanticScore >= 18 && result.semanticScore <= 97);
      assert.ok(result.skillGaps.length >= 2);
      assert.ok(result.targetedActionPlan.length >= 3);
      assert.equal(result.practiceQuestions.length, 5);
      assert.ok(result.retrievedSources.length > 0);
      assert.ok(result.chunkMatches.length > 0);
    });
  });
});
