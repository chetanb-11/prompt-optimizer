import { createHash } from 'node:crypto';
import { generateJSON, generateJSONStream, countTokens, MODEL } from './geminiService.js';
import { MODE_PROMPTS, PRESET_INSTRUCTIONS, OPTIMIZE_SCHEMA } from '../prompts/systemPrompts.js';
import { estimateCost } from '../utils/tokenEstimator.js';
import { AppError } from '../middleware/errorHandler.js';
import { requestDeadlineMs } from '../middleware/requestDiagnostics.js';
import { findMissingDetails } from '../utils/detailCheck.js';

const MAX_INPUT_CHARS = 12000;
const CACHE_MAX_ENTRIES = 300;
const CACHE_TTL_MS = 60 * 60 * 1000;
const REPAIR_MIN_REMAINING_MS = 28000;
const optimizeCache = new Map();

function buildCacheKey({ prompt, modeKey, preset, context, iteration, model }) {
  const normalized = prompt.trim().replace(/\s+/g, ' ');
  return createHash('sha256')
    .update(JSON.stringify({ prompt: normalized, model, modeKey, preset: preset || null, context: context || null, iteration: iteration ?? null }))
    .digest('hex');
}

function getCachedOptimization(key) {
  const entry = optimizeCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.createdAt > CACHE_TTL_MS) {
    optimizeCache.delete(key);
    return null;
  }
  optimizeCache.delete(key);
  optimizeCache.set(key, entry);
  return entry.value;
}

function setCachedOptimization(key, value) {
  if (optimizeCache.size >= CACHE_MAX_ENTRIES) {
    const oldestKey = optimizeCache.keys().next().value;
    if (oldestKey !== undefined) optimizeCache.delete(oldestKey);
  }
  optimizeCache.set(key, { value, createdAt: Date.now() });
}

async function optimize({ prompt, mode, toneStyle, preset, context, iteration }, onChunk, options = {}) {
  prompt = prompt.slice(0, MAX_INPUT_CHARS);
  if (typeof context === 'string') {
    context = context.slice(0, MAX_INPUT_CHARS);
  }
  const modeKey = mode === 'tone' ? 'tone_' + (toneStyle || 'formal') : mode;
  if (!Object.hasOwn(MODE_PROMPTS, modeKey)) {
    throw new AppError('Unsupported optimization mode or tone.', 400, mode === 'tone' ? 'INVALID_TONE' : 'INVALID_MODE');
  }

  const primaryModel = options.model || MODEL;
  const cacheKey = buildCacheKey({ prompt, modeKey, preset, context, iteration, model: primaryModel });
  const cached = getCachedOptimization(cacheKey);
  if (cached) {
    if (onChunk && cached.optimized) onChunk(cached.optimized);
    return cached;
  }

  let systemPrompt = MODE_PROMPTS[modeKey];
  if (preset && Object.hasOwn(PRESET_INSTRUCTIONS, preset)) {
    systemPrompt += '\n\n' + PRESET_INSTRUCTIONS[preset];
  }

  let label = 'PROMPT TO OPTIMIZE';
  if (iteration !== undefined) {
    label = 'PROMPT TO FURTHER OPTIMIZE (iteration ' + iteration + ')';
    systemPrompt += '\n\nNOTE: This prompt has already been optimized ' + (iteration - 1) +
      ' time(s). Apply further refinements. Focus on areas that could still be improved and preserve previous improvements.';
  }

  let userMessage = label + ':\n' + JSON.stringify(prompt);
  if (context) {
    userMessage = 'CONTEXT (use this to inform your optimization):\n' + JSON.stringify(context) + '\n\n' + userMessage;
  }

  const { signal } = options;
  const originalTokensPromise = countTokens(prompt, signal, primaryModel).catch((err) => {
    if (signal?.aborted) return null;
    throw err;
  });

  const generationOptions = { ...options, includeModel: true, deepThinking: modeKey === 'clarity' };
  const generate = (message) => onChunk
    ? generateJSONStream(systemPrompt, message, OPTIMIZE_SCHEMA, onChunk, generationOptions)
    : generateJSON(systemPrompt, message, OPTIMIZE_SCHEMA, generationOptions);

  let generated = await generate(userMessage);
  const missing = findMissingDetails(prompt, generated.data.optimized);
  const canRepair = (!onChunk || options.onReset) &&
    requestDeadlineMs() - performance.now() > REPAIR_MIN_REMAINING_MS;
  if (missing.length > 0 && canRepair) {
    signal?.throwIfAborted();
    if (onChunk) await options.onReset();
    try {
      const repaired = await generate(userMessage +
        '\n\nDETAILS A PREVIOUS REWRITE LEFT OUT. Include every one of them exactly:\n' + JSON.stringify(missing));
      if (findMissingDetails(prompt, repaired.data.optimized).length < missing.length) generated = repaired;
    } catch (error) {
      // The first rewrite is still usable, so keep it unless the user left.
      if (signal?.aborted) throw error;
    }
  }
  const { data: result, model } = generated;

  signal?.throwIfAborted();
  const [original, optimized] = await Promise.all([
    model === primaryModel ? originalTokensPromise : countTokens(prompt, signal, model),
    countTokens(result.optimized, signal, model),
  ]);
  signal?.throwIfAborted();

  const output = {
    ...(iteration === undefined ? { original: prompt, mode, preset: preset || null } : { iteration }),
    optimized: result.optimized,
    explanation: result.explanation,
    tokenCount: { original, optimized },
    estimatedCost: estimateCost(original, optimized, model),
  };
  setCachedOptimization(cacheKey, output);
  return output;
}

export function optimizePrompt(input) {
  return optimize({ ...input, iteration: undefined });
}

export function reOptimize(input) {
  return optimize(input);
}

export function optimizePromptStream(input, onChunk, options) {
  return optimize({ ...input, iteration: undefined }, onChunk, options);
}

export function reOptimizeStream(input, onChunk, options) {
  return optimize(input, onChunk, options);
}
