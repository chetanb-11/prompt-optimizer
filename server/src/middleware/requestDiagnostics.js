import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';

import { modelErrorInfo } from '../utils/modelErrors.js';
import { AppError } from './errorHandler.js';

const requests = new AsyncLocalStorage();
const REQUEST_TIMEOUT_MS = 55000;
// Optimizing may include a second pass. Questions must never hold up the real work.
const OPERATION_TIMEOUT_MS = { optimize: 75000, reoptimize: 75000, questions: 15000 };
const operations = new Map([
  ['/optimize', 'optimize'], ['/optimize/iterate', 'reoptimize'], ['/optimize/questions', 'questions'],
  ['/score', 'score'], ['/compare', 'compare'], ['/convert', 'convert'], ['/chain', 'chain'],
]);

export function requestDiagnostics(req, res, next) {
  const operation = operations.get(req.path.toLowerCase().replace(/\/$/, ''));
  if (req.method !== 'POST' || !operation) return next();

  const started = performance.now();
  const timeoutMs = OPERATION_TIMEOUT_MS[operation] ?? REQUEST_TIMEOUT_MS;
  const controller = new AbortController();
  const deadline = setTimeout(() => {
    controller.abort(new AppError('AI request timed out. Please try again.', 504, 'AI_TIMEOUT'));
  }, timeoutMs);
  const request = {
    signal: controller.signal,
    requestId: randomUUID(), operation, started, deadline: started + timeoutMs,
    firstOutputMs: null, errorCode: null,
  };
  res.setHeader('X-Request-Id', request.requestId);

  function finish(outcome) {
    clearTimeout(deadline);
    res.off('finish', onFinish);
    res.off('close', onClose);
    console.info(JSON.stringify({
      event: 'request_finished', requestId: request.requestId, operation, outcome,
      status: res.headersSent ? res.statusCode : null,
      errorCode: request.errorCode, firstOutputMs: request.firstOutputMs,
      durationMs: Math.round(performance.now() - request.started),
    }));
  }
  function onFinish() {
    finish(request.errorCode || res.statusCode >= 400 ? 'failed' : 'completed');
  }
  function onClose() {
    controller.abort(new AppError('Client disconnected.', 499, 'CLIENT_DISCONNECTED'));
    finish('client_disconnected');
  }
  res.once('finish', onFinish);
  res.once('close', onClose);
  requests.run(request, next);
}

export function requestSignal() {
  return requests.getStore()?.signal;
}

export function requestDeadlineMs() {
  return requests.getStore()?.deadline ?? performance.now() + REQUEST_TIMEOUT_MS;
}

export function recordFirstOutput() {
  const request = requests.getStore();
  if (request && request.firstOutputMs === null) {
    request.firstOutputMs = Math.round(performance.now() - request.started);
  }
}

export function recordRequestError(code) {
  const request = requests.getStore();
  if (request) request.errorCode = code;
}

export function logModelEvent(event, model, error) {
  const { providerStatus, errorName, errorCode } = modelErrorInfo(error);
  console.warn(JSON.stringify({
    event, requestId: requests.getStore()?.requestId ?? null, model,
    providerStatus, errorName, errorCode,
  }));
}

export function recordModelTiming(stage, started) {
  console.info(JSON.stringify({
    event: 'model_timing', requestId: requests.getStore()?.requestId ?? null,
    stage, durationMs: Math.round(performance.now() - started),
  }));
}
