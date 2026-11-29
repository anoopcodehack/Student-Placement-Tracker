const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

/**
 * Pure helper logic for Prep Question bank filtering & search
 */
function filterPrepQuestions(questions = [], filters = {}) {
  const { topic, difficulty, company, search } = filters;

  return questions.filter(q => {
    if (topic && q.topic !== topic) return false;
    if (difficulty && q.difficulty !== difficulty) return false;
    if (company && (!q.companies || !q.companies.some(c => c.toLowerCase() === company.toLowerCase()))) {
      return false;
    }
    if (search) {
      const term = search.toLowerCase();
      const inTitle = q.title && q.title.toLowerCase().includes(term);
      const inQuestion = q.question && q.question.toLowerCase().includes(term);
      const inSubTopic = q.subTopic && q.subTopic.toLowerCase().includes(term);
      if (!inTitle && !inQuestion && !inSubTopic) return false;
    }
    return true;
  });
}

function validatePrepSubmission(data) {
  const errors = [];
  if (!data.title || !data.title.trim()) errors.push('Title is required');
  if (!data.topic) errors.push('Topic is required');
  if (!['DSA', 'SQL', 'Core CS', 'Web Dev', 'Aptitude', 'HR'].includes(data.topic)) {
    errors.push('Invalid topic category');
  }
  if (!data.question || !data.question.trim()) errors.push('Question content is required');
  if (!data.solution || !data.solution.trim()) errors.push('Solution explanation is required');
  return { isValid: errors.length === 0, errors };
}

describe('Company Prep Hub & Question Bank Logic Unit Tests', () => {
  const sampleBank = [
    {
      id: 1,
      title: 'Two Sum Problem',
      topic: 'DSA',
      subTopic: 'Arrays & Hashing',
      difficulty: 'Easy',
      companies: ['Amazon', 'Google'],
      question: 'Given an array of integers...',
      solution: 'Use a hash map to store complements...',
      likes: 12,
    },
    {
      id: 2,
      title: 'Second Highest Salary',
      topic: 'SQL',
      subTopic: 'Aggregation',
      difficulty: 'Medium',
      companies: ['Amazon', 'Infosys'],
      question: 'Write a SQL query to get the second highest salary...',
      solution: 'SELECT MAX(salary) FROM Employee WHERE salary < ...',
      likes: 8,
    },
    {
      id: 3,
      title: 'Explain Event Loop in Node.js',
      topic: 'Core CS',
      subTopic: 'OS & Runtimes',
      difficulty: 'Medium',
      companies: ['Microsoft', 'Uber'],
      question: 'Explain libuv and the phases of the event loop...',
      solution: 'Microtasks run before the next phase...',
      likes: 15,
    },
  ];

  it('filters questions by topic accurately', () => {
    const dsaResults = filterPrepQuestions(sampleBank, { topic: 'DSA' });
    assert.equal(dsaResults.length, 1);
    assert.equal(dsaResults[0].title, 'Two Sum Problem');
  });

  it('filters questions by tagged target company case-insensitively', () => {
    const amazonResults = filterPrepQuestions(sampleBank, { company: 'amazon' });
    assert.equal(amazonResults.length, 2);
  });

  it('filters questions by search term across title, question, and subtopics', () => {
    const searchResults = filterPrepQuestions(sampleBank, { search: 'event loop' });
    assert.equal(searchResults.length, 1);
    assert.equal(searchResults[0].id, 3);
  });

  it('validates required fields for peer question submissions', () => {
    const valid = validatePrepSubmission({
      title: 'Reverse Linked List',
      topic: 'DSA',
      question: 'Reverse a singly linked list in-place.',
      solution: 'Iterate with prev, curr, next pointers.',
    });
    assert.equal(valid.isValid, true);
    assert.equal(valid.errors.length, 0);

    const invalid = validatePrepSubmission({
      title: '',
      topic: 'InvalidTopic',
      question: '',
      solution: '',
    });
    assert.equal(invalid.isValid, false);
    assert.ok(invalid.errors.length >= 4);
  });
});
