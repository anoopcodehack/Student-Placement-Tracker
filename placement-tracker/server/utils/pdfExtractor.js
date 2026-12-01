const pdfParseModule = require('pdf-parse');

/**
 * Extracts plain text from an uploaded PDF buffer, supporting both
 * pdf-parse v1 function exports and v2 PDFParse class exports.
 */
async function extractPdfText(buffer) {
  if (!buffer) throw new Error('No PDF buffer provided');
  const Parser = pdfParseModule?.PDFParse || pdfParseModule?.default || pdfParseModule;

  if (typeof Parser === 'function' && Parser.prototype?.getText) {
    const parser = new Parser({ data: buffer });
    const result = await parser.getText();
    return result?.text || '';
  }

  if (typeof pdfParseModule === 'function') {
    const result = await pdfParseModule(buffer);
    return result?.text || '';
  }

  throw new Error('pdf-parse is not available in the expected format');
}

module.exports = { extractPdfText };
