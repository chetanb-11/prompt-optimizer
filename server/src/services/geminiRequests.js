import { setTimeout as delayWithSignal } from 'node:timers/promises';
import { AppError } from '../middleware/errorHandler.js';
import { logModelEvent, recordModelTiming, requestDeadlineMs, requestSignal } from '../middleware/requestDiagnostics.js';
import { modelErrorInfo } from '../utils/modelErrors.js';
import { roughTokenCount } from '../utils/tokenEstimator.js';

const FALLBACK_MODEL = process.env.GEMINI_FALLBACK_MODEL || 'gemini-3.8-flash';

// ── Retry & Timeout Configuration ─────────────────────────
const MAX_ATTEMPTS = 3; // 1 initial attempt + up to 2 retries
const FIRST_CHUNK_TIMEOUT_MS = 10000;
const STREAM_IDLE_TIMEOUT_MS = 10000;
const NON_STREAM_TIMEOUT_MS = 45000;
const FALLBACK_RESERVE_MS = 20000;
const TOKEN_COUNT_TIMEOUT_MS = 1000;
const BASE_DELAY_MS = 500; // Exponential backoff with jitter before fallback

/**
 * Sleep for a specified duration.
 */
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Classify a Gemini API error into an AppError with the correct status/code.
 */
function classifyGeminiError(error) {
  const { providerStatus: status } = modelErrorInfo(error);

  if (status === 408 || status === 504 || error?.name === 'TimeoutError') {
    return new AppError('AI request timed out. Please try again.', 504, 'AI_TIMEOUT');
  }
  if (status === 429) {
    return new AppError(
      'AI rate limit exceeded. Please wait a moment and try again.',
      429,
      'RATE_LIMIT'
    );
  }
  if (status === 403 || status === 401) {
    return new AppError(
      'API key is invalid or quota exceeded. Check your Gemini API key.',
      403,
      'AUTH_ERROR'
    );
  }
  if (status === 400) {
    return new AppError(
      'Invalid request to AI model. The prompt may be too long or contain unsupported content.',
      400,
      'BAD_REQUEST'
    );
  }
  if (status === 503) {
    return new AppError(
      'AI model is experiencing high demand. Please try again in a few seconds.',
      503,
      'AI_OVERLOADED'
    );
  }

  return new AppError(
    'AI service is temporarily unavailable. Please try again.',
    503,
    'AI_UNAVAILABLE'
  );
}

async function withSignal(signal, run) {
  if (!signal) return run();
  signal.throwIfAborted();
  let onAbort;
  const aborted = new Promise((_, reject) => {
    onAbort = () => reject(signal.reason);
    signal.addEventListener('abort', onAbort, { once: true });
  });
  try {
    return await Promise.race([run(), aborted]);
  } finally {
    signal.removeEventListener('abort', onAbort);
  }
}

export async function generateWithRetry(apiFn, primaryModel, signal = requestSignal(), stream) {
  const started = performance.now();
  try {
    return await withSignal(signal, () => attemptGeneration(apiFn, primaryModel, signal, stream));
  } finally {
    recordModelTiming('generation', started);
  }
}

async function runAttempt(apiFn, model, signal, onText, timeoutMs) {
  if (timeoutMs <= 0) throw new DOMException('Attempt timed out', 'TimeoutError');
  const controller = new AbortController();
  const attemptSignal = signal ? AbortSignal.any([signal, controller.signal]) : controller.signal;
  const timeout = () => controller.abort(new DOMException('Attempt timed out', 'TimeoutError'));
  let timer = setTimeout(timeout, timeoutMs);

  // Every provider chunk counts as activity, even if it has no preview text.
  function onStreamChunk(delta) {
    attemptSignal.throwIfAborted();
    clearTimeout(timer);
    timer = setTimeout(timeout, STREAM_IDLE_TIMEOUT_MS);
    if (delta) onText(delta);
  }

  try {
    return await withSignal(attemptSignal, () => apiFn(model, attemptSignal, onText && onStreamChunk));
  } finally {
    clearTimeout(timer);
  }
}

async function attemptGeneration(apiFn, primaryModel, signal, stream) {
  // All primary attempts and backoff share one budget. Leave time for token counts too.
  const deadline = requestDeadlineMs();
  const primaryDeadline = !stream && primaryModel !== FALLBACK_MODEL
    ? deadline - FALLBACK_RESERVE_MS - TOKEN_COUNT_TIMEOUT_MS
    : deadline;
  let model = primaryModel;
  for (let attempt = 1; ; attempt++) {
    signal?.throwIfAborted();
    const isFallback = model !== primaryModel;
    const timeoutMs = stream ? (stream.firstChunkTimeoutMs ?? FIRST_CHUNK_TIMEOUT_MS)
      : Math.min(NON_STREAM_TIMEOUT_MS, (isFallback ? deadline : primaryDeadline) - performance.now());
    let sentText = false;
    const onText = stream && (delta => {
      sentText = true;
      try {
        stream.onChunk(delta);
      } catch {
        // A failed client write is not a dropped Gemini connection.
        throw new AppError('Stream interrupted. Please try again.', 502, 'STREAM_INTERRUPTED');
      }
    });

    try {
      return await runAttempt(apiFn, model, signal, onText, timeoutMs);
    } catch (error) {
      signal?.throwIfAborted();
      if (isFallback) logModelEvent('fallback_failed', model, error);
      if (error instanceof AppError) throw error;
      const { providerStatus: status, dropped, cancelled } = modelErrorInfo(error);
      if (cancelled) throw error;
      const timedOut = !status && error?.name === 'TimeoutError';
      const canReplay = !sentText || typeof stream.onReset === 'function';
      const retryable = !isFallback && attempt < MAX_ATTEMPTS &&
        (dropped || [429, 500, 503, 504].includes(status) ||
          // After a long thinking wait, the fallback is a better use of the remaining time.
          (timedOut && stream && !stream.firstChunkTimeoutMs));
      const delay = retryable ? Math.round(BASE_DELAY_MS * 2 ** (attempt - 1) * (0.75 + Math.random() * 0.5)) : 0;
      const retry = retryable && (stream || performance.now() + delay < primaryDeadline);
      const canFallback = model !== FALLBACK_MODEL &&
        (dropped || timedOut || status === 404 || status === 408 || status === 429 || status >= 500);

      if (!canReplay || (!retry && !canFallback)) {
        if (!isFallback) logModelEvent('model_failed', model, error);
        if (sentText && error?.name !== 'TimeoutError') {
          throw new AppError('Stream interrupted. Please try again.', 502, 'STREAM_INTERRUPTED');
        }
        throw classifyGeminiError(error);
      }

      if (retry) {
        logModelEvent('model_retry', model, error);
        if (signal) await delayWithSignal(delay, undefined, { signal });
        else await sleep(delay);
      } else {
        model = FALLBACK_MODEL;
        logModelEvent('model_fallback', model, error);
      }

      if (sentText) await stream.onReset();
    }
  }
}

export async function countWithDeadline(models, model, text, request = requestSignal()) {
  const started = performance.now();
  const controller = new AbortController();
  const signal = request ? AbortSignal.any([request, controller.signal]) : controller.signal;
  const timer = setTimeout(() => controller.abort(), TOKEN_COUNT_TIMEOUT_MS);
  try {
    const response = await withSignal(signal, () =>
      models.countTokens({ model, contents: text, config: { abortSignal: signal } })
    );
    return response.totalTokens ?? roughTokenCount(text);
  } catch (error) {
    request?.throwIfAborted();
    logModelEvent(controller.signal.aborted ? 'token_count_timeout' : 'token_count_failed', model, error);
    return roughTokenCount(text);
  } finally {
    clearTimeout(timer);
    recordModelTiming('token_count', started);
  }
}
