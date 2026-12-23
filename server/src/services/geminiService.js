import { generateWithRetry, countWithDeadline } from './geminiRequests.js';
import { requestSignal } from '../middleware/requestDiagnostics.js';
import { optimizedTextDecoder } from './optimizedTextDecoder.js';
import { GoogleGenAI } from '@google/genai';
import { AppError } from '../middleware/errorHandler.js';
import dotenv from 'dotenv';

dotenv.config();

// ── Initialize Gemini Client ───────────────────────────────
let ai;
function getClient() {
  if (!process.env.GEMINI_API_KEY?.trim()) {
    throw new AppError('Gemini API key is missing.', 503, 'AI_NOT_CONFIGURED');
  }
  return ai ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
}
export const MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';

function logGeminiTiming(startedAt, firstTokenAt, inputChars) {
  const now = performance.now();
  const total = ((now - startedAt) / 1000).toFixed(2);
  const ttft = (((firstTokenAt ?? now) - startedAt) / 1000).toFixed(2);
  console.log(`[gemini] ttft=${ttft}s total=${total}s inputChars=${inputChars}`);
}

function combineSignals(a, b) {
  const signals = [a, b].filter(Boolean);
  if (signals.length === 0) return undefined;
  return signals.length === 1 ? signals[0] : AbortSignal.any(signals);
}

function getThinkingConfig(model) {
  const envBudget = process.env.GEMINI_THINKING_BUDGET;
  if (envBudget !== undefined && envBudget !== '') {
    const parsed = Number.parseInt(envBudget, 10);
    if (Number.isInteger(parsed) && parsed >= 0) {
      return { thinkingBudget: parsed };
    }
  }
  if (model.includes('2.5-flash') && !model.includes('lite')) {
    return { thinkingBudget: 0 };
  }
  return undefined;
}

/**
 * Generate a JSON-structured response from Gemini.
 * Uses structured output (responseJsonSchema) to guarantee parseable JSON.
 *
 * @param {string} systemPrompt - System instruction for the model
 * @param {string} userPrompt - User's input text
 * @param {object} schema - JSON schema for structured output
 * @param {object} [options] - Optional config overrides
 * @returns {Promise<object>} Parsed JSON response
 */
export async function generateJSON(systemPrompt, userPrompt, schema, options = {}) {
  const startedAt = performance.now();
  const inputChars = (systemPrompt?.length || 0) + (userPrompt?.length || 0);
  try {
    const response = await generateWithRetry(
      async (model, signal) => {
        const thinkingConfig = getThinkingConfig(model);
        const res = await getClient().models.generateContent({
          model,
          contents: userPrompt,
          config: {
            abortSignal: signal,
            systemInstruction: systemPrompt,
            responseMimeType: 'application/json',
            responseJsonSchema: schema,
            ...(thinkingConfig ? { thinkingConfig } : {}),
            temperature: options.temperature ?? 0.4,
            maxOutputTokens: options.maxTokens ?? 1024,
          },
        });

        const text = res.text;
        if (!text) {
          throw new AppError('Empty response from AI model.', 502, 'EMPTY_RESPONSE');
        }

        return JSON.parse(text);
      },
      options.model || MODEL,
      combineSignals(requestSignal(), options.signal)
    );

    return response;
  } finally {
    logGeminiTiming(startedAt, undefined, inputChars);
  }
}

/**
 * Generate plain text response from Gemini (no JSON schema).
 */
export async function generateText(systemPrompt, userPrompt, options = {}) {
  const startedAt = performance.now();
  const inputChars = (systemPrompt?.length || 0) + (userPrompt?.length || 0);
  try {
    const response = await generateWithRetry(
      async (model, signal) => {
        const thinkingConfig = getThinkingConfig(model);
        const res = await getClient().models.generateContent({
          model,
          contents: userPrompt,
          config: {
            abortSignal: signal,
            systemInstruction: systemPrompt,
            ...(thinkingConfig ? { thinkingConfig } : {}),
            temperature: options.temperature ?? 0.4,
            maxOutputTokens: options.maxTokens ?? 1024,
          },
        });

        return res.text || '';
      },
      options.model || MODEL,
      combineSignals(requestSignal(), options.signal)
    );

    return response;
  } finally {
    logGeminiTiming(startedAt, undefined, inputChars);
  }
}

/**
 * Generate a JSON-structured response from Gemini with streaming.
 * Streams decoded optimized text, then parses the full response as JSON.
 *
 * @param {string} systemPrompt - System instruction for the model
 * @param {string} userPrompt - User's input text
 * @param {object} schema - JSON schema for structured output
 * @param {Function} onChunk - Callback receiving each text chunk as it arrives
 * @param {object} [options] - Optional config overrides
 * @returns {Promise<object>} Parsed JSON response (after streaming completes)
 */
export async function generateJSONStream(systemPrompt, userPrompt, schema, onChunk, options = {}) {
  const startedAt = performance.now();
  const inputChars = (systemPrompt?.length || 0) + (userPrompt?.length || 0);
  let firstTokenAt;
  try {
    const response = await generateWithRetry(
      async (model, signal) => {
        const thinkingConfig = getThinkingConfig(model);
        const stream = await getClient().models.generateContentStream({
          model,
          contents: userPrompt,
          config: {
            abortSignal: signal,
            systemInstruction: systemPrompt,
            responseMimeType: 'application/json',
            responseJsonSchema: schema,
            ...(thinkingConfig ? { thinkingConfig } : {}),
            temperature: options.temperature ?? 0.4,
            maxOutputTokens: options.maxTokens ?? 1024,
          },
        });

        let fullText = '';
        const decode = optimizedTextDecoder();

        try {
          for await (const chunk of stream) {
            signal?.throwIfAborted();
            const text = chunk.text || '';
            if (text) {
              if (!firstTokenAt) firstTokenAt = performance.now();
              fullText += text;
              const delta = decode(text);
              if (delta) {
                onChunk(delta);
                signal?.throwIfAborted();
              }
            }
          }
        } catch (error) {
          signal?.throwIfAborted();
          if (!fullText) throw error;
          throw new AppError('Stream interrupted. Please try again.', 502, 'STREAM_INTERRUPTED');
        }

        signal?.throwIfAborted();
        if (!fullText) {
          throw new AppError('Empty response from AI model.', 502, 'EMPTY_RESPONSE');
        }

        return JSON.parse(fullText);
      },
      options.model || MODEL,
      combineSignals(requestSignal(), options.signal)
    );

    return response;
  } finally {
    logGeminiTiming(startedAt, firstTokenAt, inputChars);
  }
}

/**
 * Count tokens for a given text using the Gemini API with a bounded deadline.
 */
export function countTokens(text, signal) {
  return countWithDeadline(getClient().models, MODEL, text, combineSignals(requestSignal(), signal));
}
