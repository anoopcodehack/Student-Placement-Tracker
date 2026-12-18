const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const PrepQuestion = require('../models/PrepQuestion');
const { generateJsonWithGemini } = require('../utils/geminiClient');
const { computeLocalSemanticEmbedding, cosineSimilarity } = require('../utils/ragEngine');
const { escapeRegex } = require('../utils/telemetry');

const FALLBACK_BANKS = {
  aptitude: (company, role) => [
    {
      question: `A train running at 72 km/h crosses a 250m platform in 26 seconds. What is the length of the train, and how does time-speed normalization apply in ${company} workload scheduling?`,
      topic: 'Speed, Time & Distance',
      difficulty: 'easy',
      hint: 'Convert 72 km/h into m/s by multiplying by 5/18 (20 m/s), then total distance = train + platform.',
    },
    {
      question: `If 6 developers complete a ${role} module in 10 days working 8 hours/day, how many days will 8 developers take working 6 hours/day? Explain your ratio calculation step-by-step.`,
      topic: 'Time & Work Proportions',
      difficulty: 'easy',
      hint: 'Total effort = developers * days * hours = constant (480 man-hours).',
    },
    {
      question: `In a ${company} server log, requests fail independently with probability 0.1. If 3 consecutive requests arrive, what is the probability that at least 1 request fails?`,
      topic: 'Probability',
      difficulty: 'medium',
      hint: 'Use complement rule: 1 - P(all 3 succeed) = 1 - (0.9)^3.',
    },
    {
      question: `Find the next number and pattern logic in the sequence: 3, 8, 18, 38, 78, __?`,
      topic: 'Logical Number Series',
      difficulty: 'medium',
      hint: 'Compare consecutive differences: +5, +10, +20, +40...',
    },
    {
      question: `A bag has 5 backend bugs and 4 UI bugs. If two bugs are triaged randomly without replacement, what is the probability that both are backend bugs?`,
      topic: 'Combinatorics & Probability',
      difficulty: 'medium',
      hint: 'Multiply sequential probabilities: (5/9) * (4/8).',
    },
  ],
  technical: (company, role) => [
    {
      question: `Explain how you would design and optimize a caching or indexing strategy for a ${company} ${role} service experiencing slow database reads under high traffic.`,
      topic: 'Databases & Caching',
      difficulty: 'medium',
      hint: 'Mention B-Tree indexing, Cache-Aside with Redis, TTL expiration, and cache invalidation.',
    },
    {
      question: `How does an LRU Cache achieve O(1) time complexity for both get(key) and put(key, value)? Walk through the data structures used.`,
      topic: 'Data Structures & Algorithms',
      difficulty: 'medium',
      hint: 'Combine a HashMap (O(1) lookup) with a Doubly Linked List (O(1) recency update and eviction).',
    },
    {
      question: `What happens in a database if two users try to claim the very last available slot at the exact same millisecond? How would you prevent overbooking?`,
      topic: 'Concurrency & ACID Transactions',
      difficulty: 'hard',
      hint: 'Discuss TOCTOU race conditions, atomic conditional updates, optimistic locking (__v), and idempotency keys.',
    },
    {
      question: `Differentiate between Process vs Thread, and explain how asynchronous non-blocking I/O scales compared to multi-threaded blocking servers.`,
      topic: 'Operating Systems & Concurrency',
      difficulty: 'medium',
      hint: 'Address memory isolation, context switching cost, event loop, and thread pools.',
    },
    {
      question: `Given a graph of N microservices with dependency pairs, how would you detect a circular deadlock and determine a safe startup order?`,
      topic: 'Graphs & Topological Sort',
      difficulty: 'medium',
      hint: "Use Kahn's BFS topological sort with in-degree tracking; cycle exists if visited < N.",
    },
  ],
  hr: (company, role) => [
    {
      question: `Tell me about yourself and why you are specifically excited about joining ${company} as a ${role}.`,
      topic: 'Motivation & Fit',
      difficulty: 'easy',
      hint: 'Use Present-Past-Future formula and connect your projects to the company mission.',
    },
    {
      question: `Describe a tough technical bug or deadline conflict you faced in a team project. What action did you take and what was the outcome?`,
      topic: 'Conflict & Ownership (STAR)',
      difficulty: 'medium',
      hint: 'Structure clearly using Situation, Task, Action, and measurable Result.',
    },
    {
      question: `Suppose you notice a critical flaw in a teammate's code 2 hours before deployment. How do you handle it diplomatically?`,
      topic: 'Teamwork & Communication',
      difficulty: 'medium',
      hint: 'Focus on blameless collaboration, verifying impact, and proposing a concrete fix together.',
    },
    {
      question: `What is the biggest technical concept you learned outside your college syllabus, and how did you apply it in a real project?`,
      topic: 'Growth Mindset & Learning',
      difficulty: 'easy',
      hint: 'Highlight real engineering concepts like testing, RAG, caching, or atomic concurrency.',
    },
    {
      question: `Where do you see yourself growing technically in your first 12–18 months at ${company}?`,
      topic: 'Career Vision',
      difficulty: 'easy',
      hint: 'Balance ownership of production systems, learning from senior engineers, and measurable impact.',
    },
  ],
};

function evaluateAnswerFallback(question, answer, round) {
  const cleanAns = String(answer || '').trim();
  const words = cleanAns.split(/\s+/).filter(Boolean);
  const wordCount = words.length;
  const lower = cleanAns.toLowerCase();

  const structureSignals = ['because', 'therefore', 'example', 'first', 'step', 'complexity', 'o(', 'acid', 'cache', 'index', 'situation', 'action', 'result', 'tradeoff', 'async', 'atomic', 'hash', 'probability', 'rate'];
  const matchedSignals = structureSignals.filter(s => lower.includes(s));

  const sim = cosineSimilarity(
    computeLocalSemanticEmbedding(question),
    computeLocalSemanticEmbedding(cleanAns)
  );

  let score = 4;
  if (wordCount >= 12) score += 1;
  if (wordCount >= 28) score += 1;
  if (wordCount >= 45) score += 1;
  if (matchedSignals.length >= 1) score += 1;
  if (matchedSignals.length >= 3) score += 1;
  if (sim >= 0.32) score += 1;
  if (wordCount < 6) score = Math.min(score, 3);
  score = Math.max(1, Math.min(10, score));

  const goodPoints = [];
  if (wordCount >= 18) goodPoints.push('Provided a clear explanation with reasonable depth.');
  if (matchedSignals.length > 0) goodPoints.push(`Referenced relevant reasoning terms (${matchedSignals.slice(0, 3).join(', ')}).`);
  if (sim >= 0.25) goodPoints.push('Answer stays focused on the core intent of the question.');
  if (goodPoints.length === 0) goodPoints.push('Attempted the core prompt directly.');

  const missedPoints = [];
  if (wordCount < 20) missedPoints.push('Expand with concrete implementation details or step-by-step reasoning.');
  if (round === 'technical' && !lower.includes('complex') && !lower.includes('o(')) {
    missedPoints.push('Include time/space complexity or architectural tradeoffs.');
  }
  if (round === 'hr' && !lower.includes('result') && !lower.includes('learn')) {
    missedPoints.push('Quantify the final outcome/Result using the STAR framework.');
  }
  if (missedPoints.length === 0) missedPoints.push('Consider discussing edge cases and failure recovery scenarios.');

  return {
    score,
    shortFeedback: score >= 8
      ? 'Strong, structured response with clear technical reasoning.'
      : score >= 6
        ? 'Solid core understanding; adding complexity/edge-case tradeoffs will elevate it.'
        : 'Brief response — expand with step-by-step mechanics and concrete examples.',
    idealAnswer: `A strong ${round} answer directly defines the mechanism, walks through step-by-step trade-offs or complexity bounds, and concludes with a concrete real-world example or edge-case safeguard.`,
    goodPoints,
    missedPoints,
  };
}

// Generate 5 questions
router.post('/questions', protect, async (req, res) => {
  try {
    const { company = 'Target Company', role = 'Software Engineer', round = 'technical' } = req.body;

    const prompt = `
You are an expert interviewer at ${company} hiring for ${role}.
Generate exactly 5 ${round} interview questions.

Respond ONLY with valid JSON array, no extra text:
[
  {
    "question": "question text",
    "topic": "topic name",
    "difficulty": "easy|medium|hard",
    "hint": "optional short hint"
  }
]

Make questions realistic and specific to ${company} and ${role}.
${round === 'aptitude' ? 'Include logical reasoning, quantitative, and verbal questions.' : ''}
${round === 'technical' ? 'Include DSA, CS fundamentals, system design, and coding concepts.' : ''}
${round === 'hr' ? 'Include behavioral, situational, and cultural fit questions.' : ''}
`;

    let questions = await generateJsonWithGemini(prompt);
    if (!Array.isArray(questions) || questions.length === 0) {
      const bankBuilder = FALLBACK_BANKS[round] || FALLBACK_BANKS.technical;
      questions = bankBuilder(company, role);

      // Enrich first 1-2 technical slots from MongoDB PrepQuestion if matching company exists
      if (round === 'technical') {
        try {
          const dbQs = await PrepQuestion.find({ companies: new RegExp(escapeRegex(company), 'i') }).limit(2).lean();
          dbQs.forEach((dq, idx) => {
            if (questions[idx]) {
              questions[idx] = {
                question: `${dq.title}: ${dq.question}`,
                topic: dq.subTopic || dq.topic || 'DSA & Engineering',
                difficulty: (dq.difficulty || 'medium').toLowerCase(),
                hint: dq.tips || dq.keyPoints?.[0] || 'Focus on optimal time and space complexity.',
              };
            }
          });
        } catch {
          // Safe ignore if PrepQuestion lookup fails
        }
      }
    }

    res.json({ success: true, data: questions.slice(0, 5) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Evaluate single answer
router.post('/evaluate', protect, async (req, res) => {
  try {
    const { question, answer, company = 'Target Company', role = 'Software Engineer', round = 'technical' } = req.body;

    const prompt = `
You are an expert interviewer at ${company} for ${role} (${round} round).

Question: ${question}
Candidate's Answer: ${answer}

Evaluate this answer and respond ONLY with valid JSON, no extra text:
{
  "score": <number 1-10>,
  "shortFeedback": "<one sentence feedback>",
  "idealAnswer": "<what a perfect answer would include in 2-3 sentences>",
  "goodPoints": ["point1", "point2"],
  "missedPoints": ["point1", "point2"]
}
`;

    let evaluation = await generateJsonWithGemini(prompt);
    if (!evaluation || typeof evaluation.score !== 'number') {
      evaluation = evaluateAnswerFallback(question, answer, round);
    }

    res.json({ success: true, data: evaluation });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Final overall result
router.post('/result', protect, async (req, res) => {
  try {
    const { company = 'Target Company', role = 'Software Engineer', round = 'technical', questions = [], answers = [], scores = [] } = req.body;

    const avg = scores.length > 0
      ? Number((scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1))
      : 5;

    const prompt = `
A candidate completed a mock ${round} interview for ${role} at ${company}.
Average score: ${avg}/10

Questions and answers:
${questions.map((q, i) => `Q${i + 1}: ${q}\nA: ${answers[i]}`).join('\n\n')}

Respond ONLY with valid JSON, no extra text:
{
  "overallFeedback": "<2-3 sentence overall assessment>",
  "tips": ["tip1", "tip2", "tip3"],
  "readiness": "<Not Ready|Needs Practice|Almost Ready|Interview Ready>"
}
`;

    let summary = await generateJsonWithGemini(prompt);
    if (!summary || !summary.readiness) {
      const readiness =
        avg >= 8 ? 'Interview Ready' :
        avg >= 6.5 ? 'Almost Ready' :
        avg >= 4.5 ? 'Needs Practice' : 'Not Ready';

      summary = {
        overallFeedback: `You completed the ${round} mock interview for ${role} at ${company} with an average score of ${avg}/10. ${avg >= 7 ? 'Your reasoning structure is solid—focus on edge cases and latency/complexity metrics to stand out.' : 'Focus on structuring answers step-by-step with concrete examples and measurable metrics.'}`,
        tips: [
          `Review ${company}-specific patterns and core CS fundamentals in Company Prep Hub.`,
          'Use the AI Placement Copilot to check semantic JD alignment and Round 1 concept gaps.',
          'Practice articulating time/space complexity and failure tradeoffs aloud under timed conditions.',
        ],
        readiness,
      };
    }

    res.json({ success: true, data: summary });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
