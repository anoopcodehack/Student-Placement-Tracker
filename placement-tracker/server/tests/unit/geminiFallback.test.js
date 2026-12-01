const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { GEMINI_MODEL_CASCADE, getGeminiClient, generateJsonWithGemini } = require('../../utils/geminiClient');

describe('Resilient Gemini Client & AI Fallback - Unit Tests', () => {
  test('GEMINI_MODEL_CASCADE includes valid supported Gemini models', () => {
    assert.ok(Array.isArray(GEMINI_MODEL_CASCADE));
    assert.ok(GEMINI_MODEL_CASCADE.length >= 2);
    assert.ok(!GEMINI_MODEL_CASCADE.includes('gemini-3.5-flash'));
  });

  test('getGeminiClient returns null safely when API key is missing or placeholder', () => {
    const prevKey = process.env.GEMINI_API_KEY;
    try {
      delete process.env.GEMINI_API_KEY;
      assert.equal(getGeminiClient(), null);

      process.env.GEMINI_API_KEY = 'your_gemini_api_key_here';
      assert.equal(getGeminiClient(), null);
    } finally {
      if (prevKey !== undefined) process.env.GEMINI_API_KEY = prevKey;
      else delete process.env.GEMINI_API_KEY;
    }
  });

  test('generateJsonWithGemini returns null gracefully when API key is missing', async () => {
    const prevKey = process.env.GEMINI_API_KEY;
    try {
      delete process.env.GEMINI_API_KEY;
      const result = await generateJsonWithGemini('Return {}');
      assert.equal(result, null);
    } finally {
      if (prevKey !== undefined) process.env.GEMINI_API_KEY = prevKey;
      else delete process.env.GEMINI_API_KEY;
    }
  });
});
