const { GoogleGenerativeAI } = require('@google/generative-ai');

const GEMINI_MODEL_CASCADE = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-1.5-flash'];

/**
 * Returns a GoogleGenerativeAI client if GEMINI_API_KEY is configured.
 */
function getGeminiClient() {
  const key = process.env.GEMINI_API_KEY;
  if (!key || !key.trim() || key.includes('your_')) return null;
  return new GoogleGenerativeAI(key.trim());
}

/**
 * Attempts to generate and parse JSON using the supported Gemini model cascade.
 * Returns null gracefully if GEMINI_API_KEY is missing, invalid, or rate-limited
 * so routes can cleanly execute deterministic/RAG fallbacks.
 */
async function generateJsonWithGemini(prompt) {
  const genAI = getGeminiClient();
  if (!genAI) return null;

  for (const modelName of GEMINI_MODEL_CASCADE) {
    try {
      const model = genAI.getGenerativeModel({ model: modelName });
      const result = await model.generateContent(prompt);
      const rawText = result?.response?.text?.() || '';
      const cleaned = rawText.replace(/```json|```/g, '').trim();
      const parsed = JSON.parse(cleaned);
      if (parsed) return parsed;
    } catch {
      // Try next supported model or gracefully fall back
    }
  }
  return null;
}

module.exports = {
  GEMINI_MODEL_CASCADE,
  getGeminiClient,
  generateJsonWithGemini,
};
