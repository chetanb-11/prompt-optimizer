import { recordFirstOutput, recordRequestError } from '../middleware/requestDiagnostics.js';
import { Router } from 'express';
import { validateBody } from '../middleware/validateRequest.js';
import { askQuestions, optimizePrompt, reOptimize, optimizePromptStream, reOptimizeStream } from '../services/optimizeService.js';
import { MAX_QUESTIONS, STRENGTHS } from '../prompts/strengthPrompts.js';

const router = Router();
const MODES = ['clarity', 'concise', 'reasoning', 'system_prompt', 'tone'];

// ── SSE Helper ─────────────────────────────────────────────
/**
 * Initialize an SSE response with proper headers.
 */
function initSSE(res) {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no'); // Disable nginx buffering
  res.flushHeaders();
  res.write(': connected\n\n');
}

/**
 * Send an SSE event to the client.
 */
function sendSSE(res, event, data) {
  if (res.destroyed || res.writableEnded) return;
  if (event === 'chunk') recordFirstOutput();
  if (event === 'error') recordRequestError(data.code);
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

async function streamOptimization(req, res, generate) {
  const controller = new AbortController();
  const abortOnDisconnect = () => {
    if (!res.writableEnded) controller.abort();
  };
  // The request body is already read. Watch the response socket for disconnects.
  res.once('close', abortOnDisconnect);
  const keepalive = setInterval(() => {
    if (!res.destroyed && !res.writableEnded) res.write(': keepalive\n\n');
  }, 10000);
  try {
    initSSE(res);
    const result = await generate(req.body, (text) => sendSSE(res, 'chunk', { text }), {
      signal: controller.signal,
      onReset: () => sendSSE(res, 'reset', {}),
      onReview: () => sendSSE(res, 'review', {}),
    });
    sendSSE(res, 'done', result);
  } catch (error) {
    if (!controller.signal.aborted) {
      sendSSE(res, 'error', {
        message: error.isOperational ? error.message : 'An unexpected error occurred. Please try again.',
        code: error.code || 'INTERNAL_ERROR',
        status: error.statusCode || 500,
      });
    }
  } finally {
    clearInterval(keepalive);
    res.off('close', abortOnDisconnect);
    if (!res.destroyed && !res.writableEnded) res.end();
  }
}

// POST /api/optimize — Optimize a prompt
router.post(
  '/',
  validateBody([
    { field: 'prompt', type: 'string', required: true, maxLength: 50000 },
    { field: 'mode', type: 'string', required: true, enum: MODES },
    { field: 'strength', type: 'string', required: false, enum: STRENGTHS },
    { field: 'toneStyle', type: 'string', required: false, enum: ['formal', 'technical', 'creative'] },
    { field: 'preset', type: 'string', required: false, enum: ['chatgpt', 'claude', 'gemini', 'api_efficient', 'beginner'] },
    { field: 'context', type: 'string', required: false, maxLength: 100000 },
    { field: 'answers', type: 'array', required: false, minItems: 0, maxItems: MAX_QUESTIONS, itemStrings: { question: 500, answer: 1000 } },
  ]),
  async (req, res, next) => {
    const wantsStream = req.body.stream === true || req.query.stream === 'true';

    if (wantsStream) return streamOptimization(req, res, optimizePromptStream);

    // ── Non-streaming path (original) ──
    try {
      const result = await optimizePrompt(req.body);
      res.json(result);
    } catch (error) {
      next(error);
    }
  }
);

// POST /api/optimize/questions — Ask what is unclear before optimizing
router.post(
  '/questions',
  validateBody([
    { field: 'prompt', type: 'string', required: true, maxLength: 50000 },
    { field: 'mode', type: 'string', required: true, enum: MODES },
    { field: 'context', type: 'string', required: false, maxLength: 100000 },
  ]),
  async (req, res, next) => {
    try {
      res.json(await askQuestions(req.body));
    } catch (error) {
      next(error);
    }
  }
);

// POST /api/optimize/iterate — Re-optimize an already-optimized prompt
router.post(
  '/iterate',
  validateBody([
    { field: 'prompt', type: 'string', required: true, maxLength: 50000 },
    { field: 'mode', type: 'string', required: true, enum: MODES },
    { field: 'strength', type: 'string', required: false, enum: STRENGTHS },
    { field: 'toneStyle', type: 'string', required: false, enum: ['formal', 'technical', 'creative'] },
    { field: 'preset', type: 'string', required: false, enum: ['chatgpt', 'claude', 'gemini', 'api_efficient', 'beginner'] },
    { field: 'context', type: 'string', required: false, maxLength: 100000 },
    { field: 'iteration', type: 'number', required: true, integer: true, min: 2 },
  ]),
  async (req, res, next) => {
    const wantsStream = req.body.stream === true || req.query.stream === 'true';

    if (wantsStream) return streamOptimization(req, res, reOptimizeStream);

    // ── Non-streaming path (original) ──
    try {
      const result = await reOptimize(req.body);
      res.json(result);
    } catch (error) {
      next(error);
    }
  }
);

export default router;
