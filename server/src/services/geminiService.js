import { generateWithRetry, countWithDeadline } from './geminiRequests.js';
import { requestSignal } from '../middleware/requestDiagnostics.js';
import { optimizedTextDecoder } from './optimizedTextDecoder.js';
import { FinishReason, GoogleGenAI, ThinkingLevel } from '@google/genai';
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

// Deeper thinking needs more output room and a longer wait for the first text.
const THINKING = {
  low: { level: ThinkingLevel.LOW },
  medium: { level: ThinkingLevel.MEDIUM, maxTokens: 16384, firstChunkTimeoutMs: 20000 },
  high: { level: ThinkingLevel.HIGH, maxTokens: 32768, firstChunkTimeoutMs: 30000 },
};

function getThinkingConfig(model, thinking) {
  const level = THINKING[thinking]?.level;
  // Gemini 3 uses levels rather than the legacy token budget.
  switch (model.split('/').at(-1)) {
    case 'gemini-3.5-flash-lite': return { thinkingLevel: level ?? ThinkingLevel.MINIMAL };
    case 'gemini-3.8-flash': return { thinkingLevel: level ?? ThinkingLevel.LOW };
  }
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

function generationConfig(model, options) {
  const thinkingConfig = getThinkingConfig(model, options.thinking);
  const geminiMajor = Number(model.match(/(?:^|\/)gemini-(\d+)\b/i)?.[1] ?? 0);
  return {
    ...(thinkingConfig ? { thinkingConfig } : {}),
    // Gemini 3 and later use the model's own sampling defaults.
    ...(geminiMajor < 3 ? { temperature: options.temperature ?? 0.4 } : {}),
    // Thinking and the visible response share the output limit.
    maxOutputTokens: options.maxTokens ?? THINKING[options.thinking]?.maxTokens ?? 8192,
  };
}

function parseJSONResponse(text, finishReason) {
  if (finishReason === FinishReason.MAX_TOKENS) {
    throw new AppError('Gemini reached the output token limit. Try a shorter prompt.', 502, 'TRUNCATED_RESPONSE');
  }
  if (!text?.trim()) {
    throw new AppError('Empty response from AI model.', 502, 'EMPTY_RESPONSE');
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new AppError('Gemini returned invalid or incomplete JSON. Please try again.', 502, 'INVALID_JSON');
  }
}

/**
 * Generate a JSON-structured response from Gemini.
 *
 * @param {string} systemPrompt - System instruction for the model
 * @param {string} userPrompt - User's input text
 * @param {object} schema - JSON schema for structured output
 * @param {object} [options] - Optional config overrides
 * @param {'low'|'medium'|'high'} [options.thinking] - Spend more thinking on quality
 * @param {boolean} [options.includeModel] - Return { data, model } for cost estimation
 * @returns {Promise<object>} Parsed JSON response or result with the successful model
 */
export async function generateJSON(systemPrompt, userPrompt, schema, options = {}) {
  const startedAt = performance.now();
  const inputChars = (systemPrompt?.length || 0) + (userPrompt?.length || 0);
  try {
    const response = await generateWithRetry(
      async (model, signal) => {
        const res = await getClient().models.generateContent({
          model,
          contents: userPrompt,
          config: {
            abortSignal: signal,
            systemInstruction: systemPrompt,
            responseMimeType: 'application/json',
            responseJsonSchema: schema,
            ...generationConfig(model, options),
          },
        });

        const data = parseJSONResponse(res.text, res.candidates?.[0]?.finishReason);
        return options.includeModel ? { data, model } : data;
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
        const res = await getClient().models.generateContent({
          model,
          contents: userPrompt,
          config: {
            abortSignal: signal,
            systemInstruction: systemPrompt,
            ...generationConfig(model, options),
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
 * @param {Function} [options.onReset] - Clear previously sent text before retry or fallback
 * @param {'low'|'medium'|'high'} [options.thinking] - Spend more thinking on quality
 * @param {boolean} [options.includeModel] - Return { data, model } for cost estimation
 * @returns {Promise<object>} Parsed JSON response or result with the successful model
 */
export async function generateJSONStream(systemPrompt, userPrompt, schema, onChunk, options = {}) {
  const startedAt = performance.now();
  const inputChars = (systemPrompt?.length || 0) + (userPrompt?.length || 0);
  let firstTokenAt;
  try {
    const response = await generateWithRetry(
      async (model, signal, onStreamChunk) => {
        const stream = await getClient().models.generateContentStream({
          model,
          contents: userPrompt,
          config: {
            abortSignal: signal,
            systemInstruction: systemPrompt,
            responseMimeType: 'application/json',
            responseJsonSchema: schema,
            ...generationConfig(model, options),
          },
        });

        let fullText = '';
        let finishReason;
        const decode = optimizedTextDecoder();

        for await (const chunk of stream) {
          signal.throwIfAborted();
          finishReason = chunk.candidates?.[0]?.finishReason ?? finishReason;
          const text = chunk.text || '';
          if (text && !firstTokenAt) firstTokenAt = performance.now();
          fullText += text;
          onStreamChunk(decode(text));
          signal.throwIfAborted();
        }

        signal.throwIfAborted();
        const data = parseJSONResponse(fullText, finishReason);
        return options.includeModel ? { data, model } : data;
      },
      options.model || MODEL,
      combineSignals(requestSignal(), options.signal),
      {
        onChunk,
        onReset: options.onReset,
        firstChunkTimeoutMs: THINKING[options.thinking]?.firstChunkTimeoutMs,
      }
    );

    return response;
  } finally {
    logGeminiTiming(startedAt, firstTokenAt, inputChars);
  }
}

/**
 * Count tokens for a given text using the Gemini API with a bounded deadline.
 */
export function countTokens(text, signal, model = MODEL) {
  return countWithDeadline(getClient().models, model, text, combineSignals(requestSignal(), signal));
}
