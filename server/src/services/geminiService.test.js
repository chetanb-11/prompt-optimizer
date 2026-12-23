import assert from 'node:assert/strict';
import test from 'node:test';
import { EventEmitter } from 'node:events';
import { requestDiagnostics } from '../middleware/requestDiagnostics.js';
import { generateWithRetry, countWithDeadline } from './geminiRequests.js';
import { estimateCost } from '../utils/tokenEstimator.js';
import { OPTIMIZE_SCHEMA, SCORE_SCHEMA, COMPARE_SCHEMA, CONVERT_SCHEMA } from '../prompts/systemPrompts.js';

process.env.GEMINI_API_KEY = 'offline-test';
const { generateJSON, generateJSONStream } = await import('./geminiService.js');
const { optimizePrompt, reOptimizeStream } = await import('./optimizeService.js');

function checkTypes(schema) {
  assert.ok(['object', 'array', 'string', 'integer', 'number', 'boolean', 'null'].includes(schema.type));
  Object.values(schema.properties ?? {}).forEach(checkTypes);
  if (schema.items) checkTypes(schema.items);
}

test('four valid schema type trees are serialized by the installed SDK', async (t) => {
  let sent;
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    const body = await new Request(url, init).json();
    sent = body.generationConfig.responseJsonSchema;
    return Response.json({ candidates: [{ content: { parts: [{ text: '{}' }] } }] });
  });
  for (const schema of [OPTIMIZE_SCHEMA, SCORE_SCHEMA, COMPARE_SCHEMA, CONVERT_SCHEMA]) {
    await generateJSON('test', 'draft', schema);
    assert.deepEqual(sent, schema);
    checkTypes(sent);
  }
});

test('partial output prevents retry after a transport failure', async (t) => {
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    calls++;
    let sent = false;
    const body = new ReadableStream({
      pull(controller) {
        if (sent) throw Object.assign(new Error('interrupted'), { status: 503 });
        sent = true;
        const chunk = { candidates: [{ content: { parts: [{ text: '{"optimized":"partial' }] } }] };
        controller.enqueue(new TextEncoder().encode('data: ' + JSON.stringify(chunk) + '\n\n'));
      },
    });
    return new Response(body, { headers: { 'Content-Type': 'text/event-stream' } });
  });
  const chunks = [];
  await assert.rejects(generateJSONStream('test', 'draft', OPTIMIZE_SCHEMA, s => chunks.push(s)),
    { code: 'STREAM_INTERRUPTED' });
  assert.deepEqual(chunks, ['partial']);
  assert.equal(calls, 1);
});

function start(run) {
  const res = new EventEmitter();
  res.setHeader = () => {};
  let pending;
  requestDiagnostics({ method: 'POST', path: '/optimize' }, res, () => { pending = run(); });
  return { res, pending };
}

test('request deadline ends generation even if the provider ignores abort', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let received;
  const { res, pending } = start(() => generateWithRetry((_, signal) => {
    received = signal;
    return new Promise(() => {});
  }, 'primary'));
  t.mock.timers.tick(55000);
  await assert.rejects(pending, { code: 'AI_TIMEOUT' });
  assert.ok(received.aborted);
  res.emit('finish');
});

test('disconnect aborts an outstanding token count', async () => {
  let received;
  const { res, pending } = start(() => countWithDeadline({
    countTokens({ config }) {
      received = config.abortSignal;
      return new Promise(() => {});
    },
  }, 'primary', 'draft'));
  res.emit('close');
  await assert.rejects(pending, { code: 'CLIENT_DISCONNECTED' });
  assert.ok(received.aborted);
});

test('disconnect interrupts retry backoff', async () => {
  let attempts = 0;
  const { res, pending } = start(() => generateWithRetry(async () => {
    attempts++;
    throw { status: 503 };
  }, 'primary'));
  await new Promise(resolve => setImmediate(resolve));
  res.emit('close');
  await assert.rejects(pending, { code: 'CLIENT_DISCONNECTED' });
  assert.equal(attempts, 1);
});

function geminiResponse(stream, text, finishReason = 'STOP') {
  const content = { parts: [{ text }] };
  if (!stream) return Response.json({ candidates: [{ content, finishReason }] });

  // The finish reason can arrive separately, without text.
  const events = [{ content }, { finishReason }]
    .map(candidate => 'data: ' + JSON.stringify({ candidates: [candidate] }) + '\n\n');
  return new Response(events.join(''), { headers: { 'Content-Type': 'text/event-stream' } });
}

for (const stream of [false, true]) {
  const kind = stream ? 'streaming JSON' : 'JSON';
  const generate = () => stream
    ? generateJSONStream('test', 'draft', OPTIMIZE_SCHEMA, () => {})
    : generateJSON('test', 'draft', OPTIMIZE_SCHEMA);

  test(kind + ' sends the lowest supported thinking level on each attempt', async t => {
    const sent = [];
    t.mock.method(globalThis, 'fetch', async (url, init) => {
      const { generationConfig } = await new Request(url, init).json();
      sent.push([generationConfig.thinkingConfig, generationConfig.maxOutputTokens]);
      if (sent.length === 1) return Response.json({ error: { code: 404 } }, { status: 404 });
      return geminiResponse(stream, '{"optimized":"better","explanation":"shorter"}');
    });

    assert.equal((await generate()).optimized, 'better');
    assert.deepEqual(sent, [
      [{ thinkingLevel: 'MINIMAL' }, 8192],
      [{ thinkingLevel: 'LOW' }, 8192],
    ]);
  });

  for (const [text, finish, code, message] of [
    ['{"optimized":"partial', 'MAX_TOKENS', 'TRUNCATED_RESPONSE', /token limit/],
    ['', 'MAX_TOKENS', 'TRUNCATED_RESPONSE', /token limit/],
    ['{"optimized":', 'STOP', 'INVALID_JSON', /invalid or incomplete JSON/],
    ['', 'STOP', 'EMPTY_RESPONSE', /Empty response/],
  ]) {
    test(kind + ' reports ' + code + (text ? ' with content' : ' without content'), async t => {
      const fetch = t.mock.method(globalThis, 'fetch', async () => geminiResponse(stream, text, finish));
      await assert.rejects(generate(), { statusCode: 502, code, message, isOperational: true });
      assert.equal(fetch.mock.callCount(), 1);
    });
  }
}

test('a truncated fallback preserves the token limit override and the specific error', async t => {
  const limits = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    const { generationConfig } = await new Request(url, init).json();
    limits.push(generationConfig.maxOutputTokens);
    if (limits.length === 1) return Response.json({ error: { code: 404 } }, { status: 404 });
    return geminiResponse(false, '{}', 'MAX_TOKENS');
  });

  await assert.rejects(generateJSON('test', 'draft', OPTIMIZE_SCHEMA, { maxTokens: 2048 }),
    { statusCode: 502, code: 'TRUNCATED_RESPONSE' });
  assert.deepEqual(limits, [2048, 2048]);
});

for (const stream of [false, true]) {
  for (const fallback of [false, true]) {
    const primary = 'gemini-3.5-flash-lite';
    const answered = fallback ? 'gemini-3.8-flash' : primary;
    const kind = stream ? 'streaming refinement' : 'optimization';
    test(kind + ' estimates the cost of ' + answered + ' and preserves it on cache hits', async t => {
      const attempts = [];
      const counts = [];
      t.mock.method(globalThis, 'fetch', async (url, init) => {
        const request = new Request(url, init);
        const [, model, method] = new URL(request.url).pathname.match(/models\/([^:]+):(.+)$/);
        if (method === 'countTokens') {
          counts.push(model);
          const { contents } = await request.json();
          return Response.json({ totalTokens: contents[0].parts[0].text === 'better' ? 100 : 200 });
        }
        attempts.push(model);
        if (fallback && model === primary) return Response.json({ error: { code: 404 } }, { status: 404 });
        return geminiResponse(stream, '{"optimized":"better","explanation":"shorter"}');
      });

      const input = { prompt: kind + answered, mode: 'clarity', iteration: 2 };
      const run = () => stream ? reOptimizeStream(input, () => {}) : optimizePrompt(input);
      const result = await run();
      assert.deepEqual(result.tokenCount, { original: 200, optimized: 100 });
      assert.deepEqual(result.estimatedCost, estimateCost(200, 100, answered));
      assert.deepEqual((await run()).estimatedCost, result.estimatedCost);
      assert.deepEqual(attempts, fallback ? [primary, answered] : [primary]);
      assert.deepEqual(counts.slice(-2), [answered, answered]);
    });
  }
}
