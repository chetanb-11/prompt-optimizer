import { createHash } from 'node:crypto';
import { generateJSON, generateJSONStream, countTokens, MODEL } from './geminiService.js';
import { MODE_PROMPTS, OPTIMIZE_SCHEMA } from '../prompts/systemPrompts.js';
import {
  ANSWERS_INSTRUCTION, DEFAULT_STRENGTH, QUESTIONS_PROMPT, QUESTIONS_SCHEMA, RESTORE_INSTRUCTION,
  REVIEW_INSTRUCTION, STRENGTH_THINKING, buildSystemPrompt, cleanQuestions,
} from '../prompts/strengthPrompts.js';
import { estimateCost } from '../utils/tokenEstimator.js';
import { AppError } from '../middleware/errorHandler.js';
import { requestDeadlineMs, requestSignal } from '../middleware/requestDiagnostics.js';
import { findMissingDetails } from '../utils/detailCheck.js';

const MAX_INPUT_CHARS = 12000;
const CACHE_MAX_ENTRIES = 300;
const CACHE_TTL_MS = 60 * 60 * 1000;
// The second pass must finish early enough to still count tokens and send the first version if it fails.
const REVIEW_MIN_MS = 18000;
const REVIEW_MAX_MS = 40000;
const FINISH_RESERVE_MS = 4000;
const optimizeCache = new Map();

function buildCacheKey({ prompt, modeKey, strength, preset, context, answers, iteration, model }) {
  const normalized = prompt.trim().replace(/\s+/g, ' ');
  return createHash('sha256')
    .update(JSON.stringify({ prompt: normalized, model, modeKey, strength, preset: preset || null, context: context || null, answers, iteration: iteration ?? null }))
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

/**
 * Run one more pass over a draft. It is an extra, so any failure keeps the draft.
 * Streaming lets a stalled model be noticed early, but the text is not shown until it is complete.
 */
async function secondPass(systemPrompt, userMessage, draft, missing, options) {
  const budget = Math.min(REVIEW_MAX_MS, requestDeadlineMs() - performance.now() - FINISH_RESERVE_MS);
  if (budget < REVIEW_MIN_MS) return null;

  options.onReview?.();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new DOMException('Review timed out', 'TimeoutError')), budget);
  const message = userMessage + '\n\nDRAFT:\n' + JSON.stringify(draft) +
    (missing.length ? '\n\nDETAILS THE DRAFT LEFT OUT. Put back every one of them exactly:\n' + JSON.stringify(missing) : '');
  try {
    const { data, model } = await generateJSONStream(systemPrompt, message, OPTIMIZE_SCHEMA, () => {}, {
      model: options.model,
      thinking: options.thinking,
      includeModel: true,
      onReset() {},
      signal: options.signal ? AbortSignal.any([options.signal, controller.signal]) : controller.signal,
    });
    return data.optimized?.trim() ? { data, model } : null;
  } catch (error) {
    // Stop only when the user left or the whole request ran out of time.
    options.signal?.throwIfAborted();
    requestSignal()?.throwIfAborted();
    console.warn(JSON.stringify({ event: 'review_failed', errorCode: error?.code ?? error?.name ?? null }));
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function optimize({ prompt, mode, toneStyle, strength, preset, context, answers, iteration }, onChunk, options = {}) {
  prompt = prompt.slice(0, MAX_INPUT_CHARS);
  if (typeof context === 'string') {
    context = context.slice(0, MAX_INPUT_CHARS);
  }
  const modeKey = mode === 'tone' ? 'tone_' + (toneStyle || 'formal') : mode;
  if (!Object.hasOwn(MODE_PROMPTS, modeKey)) {
    throw new AppError('Unsupported optimization mode or tone.', 400, mode === 'tone' ? 'INVALID_TONE' : 'INVALID_MODE');
  }
  // Pages opened before this setting existed do not send it.
  strength ??= DEFAULT_STRENGTH[mode];
  answers = (answers || []).map(({ question, answer }) => ({ question: question.trim(), answer: answer.trim() }));

  const primaryModel = options.model || MODEL;
  const cacheKey = buildCacheKey({ prompt, modeKey, strength, preset, context, answers, iteration, model: primaryModel });
  const cached = getCachedOptimization(cacheKey);
  if (cached) {
    if (onChunk && cached.optimized) onChunk(cached.optimized);
    return cached;
  }

  let systemPrompt = buildSystemPrompt({ mode, modeKey, strength, preset });
  if (answers.length) systemPrompt += '\n\n' + ANSWERS_INSTRUCTION;

  let label = 'PROMPT TO OPTIMIZE';
  if (iteration !== undefined) {
    label = 'PROMPT TO FURTHER OPTIMIZE (iteration ' + iteration + ')';
    systemPrompt += '\n\nNOTE: This prompt has already been optimized ' + (iteration - 1) +
      ' time(s). Review it as a strict expert: look for contradictions, gaps a top expert would notice, vague lines and filler.' +
      ' Apply further refinements only where they clearly improve it, and preserve previous improvements. Longer is not better.';
  }

  let userMessage = label + ':\n' + JSON.stringify(prompt);
  if (context) {
    userMessage = 'CONTEXT (use this to inform your optimization):\n' + JSON.stringify(context) + '\n\n' + userMessage;
  }
  if (answers.length) {
    userMessage += '\n\nTHE USER\'S ANSWERS TO CLARIFYING QUESTIONS:\n' + JSON.stringify(answers);
  }

  const { signal } = options;
  const originalTokensPromise = countTokens(prompt, signal, primaryModel).catch((err) => {
    if (signal?.aborted) return null;
    throw err;
  });

  const generationOptions = { ...options, includeModel: true, thinking: STRENGTH_THINKING[strength] };
  let generated = onChunk
    ? await generateJSONStream(systemPrompt, userMessage, OPTIMIZE_SCHEMA, onChunk, generationOptions)
    : await generateJSON(systemPrompt, userMessage, OPTIMIZE_SCHEMA, generationOptions);

  // Re-optimize already is a review of an earlier result, so it gets no extra one.
  const wantsReview = strength !== 'light' && iteration === undefined;
  const source = [prompt, ...answers.map(item => item.answer)].join('\n');
  const missing = findMissingDetails(source, generated.data.optimized);
  let review;
  if (wantsReview || missing.length > 0) {
    signal?.throwIfAborted();
    const draft = generated.data.optimized;
    const reviewed = await secondPass(
      systemPrompt + '\n\n' + (wantsReview ? REVIEW_INSTRUCTION : RESTORE_INSTRUCTION),
      userMessage, draft, missing,
      // One deep draft is enough. Medium thinking keeps the second pass inside the time limit.
      { ...options, thinking: wantsReview ? 'medium' : undefined }
    );
    if (reviewed) {
      const stillMissing = findMissingDetails(source, reviewed.data.optimized);
      const lostSomething = stillMissing.some(detail => !missing.includes(detail));
      const restoredSomething = stillMissing.length < missing.length;
      const mustStayShort = mode === 'concise' || preset === 'api_efficient';
      const grew = mustStayShort && reviewed.data.optimized.length > draft.length;
      const better = !lostSomething && (restoredSomething || (wantsReview && !grew));
      if (better) generated = reviewed;
      review = better ? 'improved' : 'kept';
    } else {
      review = 'skipped';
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
    strength,
    ...(wantsReview ? { review } : {}),
    optimized: result.optimized,
    explanation: result.explanation,
    tokenCount: { original, optimized },
    estimatedCost: estimateCost(original, optimized, model),
  };
  // Without its second pass this is not the best result, so let the next try do better.
  if (review !== 'skipped') setCachedOptimization(cacheKey, output);
  return output;
}

/** Ask up to three questions, or none when the prompt is already clear. */
export async function askQuestions({ prompt, mode, context }) {
  const message = (context ? 'CONTEXT:\n' + JSON.stringify(context.slice(0, MAX_INPUT_CHARS)) + '\n\n' : '') +
    'KIND OF IMPROVEMENT: ' + mode + '\n\nPROMPT:\n' + JSON.stringify(prompt.slice(0, MAX_INPUT_CHARS));
  // Streaming notices a stalled model sooner.
  const { questions } = await generateJSONStream(QUESTIONS_PROMPT, message, QUESTIONS_SCHEMA, () => {}, { thinking: 'medium' });
  return { questions: cleanQuestions(questions) };
}

export function optimizePrompt(input) {
  return optimize({ ...input, iteration: undefined });
}

// The questions were already answered in the first result.
export function reOptimize(input) {
  return optimize({ ...input, answers: undefined });
}

export function optimizePromptStream(input, onChunk, options) {
  return optimize({ ...input, iteration: undefined }, onChunk, options);
}

export function reOptimizeStream(input, onChunk, options) {
  return optimize({ ...input, answers: undefined }, onChunk, options);
}
