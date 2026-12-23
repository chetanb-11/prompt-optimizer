import { generateJSON } from './geminiService.js';
import { CONVERSION_PROMPTS, CONVERT_PARTS_SCHEMA, CONVERT_SCHEMA } from '../prompts/systemPrompts.js';
import { buildConvertedJSON, buildApiCode } from './convertBuilders.js';
import { AppError } from '../middleware/errorHandler.js';

/**
 * Convert a prompt into a specified format (JSON, Chat, API-ready).
 */
export async function convertPrompt({ prompt, format }) {
  const formatPrompt = CONVERSION_PROMPTS[format];
  if (!formatPrompt) {
    throw new AppError(
      `Unsupported format: "${format}". Use: json, chat, api.`,
      400,
      'INVALID_FORMAT'
    );
  }

  const userMessage = `PROMPT TO CONVERT:\n${JSON.stringify(prompt)}`;

  if (format === 'json') {
    const result = await generateJSON(formatPrompt, userMessage, CONVERT_PARTS_SCHEMA);
    return {
      original: prompt,
      format,
      converted: buildConvertedJSON(result.system, prompt),
      explanation: 'Structured JSON built by the server with 2-space indentation. Keeps your prompt unchanged and omits temperature and token limit guesses.',
    };
  }

  if (format === 'api') {
    const result = await generateJSON(formatPrompt, userMessage, CONVERT_PARTS_SCHEMA);
    return {
      original: prompt,
      format,
      converted: buildApiCode(result.system, prompt),
      explanation: 'JavaScript fetch template that reads GEMINI_API_KEY from the environment, uses YOUR_MODEL_NAME as a placeholder, escapes prompt text with JSON.stringify, and checks API errors.',
    };
  }

  const result = await generateJSON(formatPrompt, userMessage, CONVERT_SCHEMA);

  return {
    original: prompt,
    format,
    converted: result.converted,
    explanation: result.explanation,
  };
}
