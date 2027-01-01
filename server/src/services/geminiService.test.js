import assert from 'node:assert/strict';
import test from 'node:test';
import { EventEmitter } from 'node:events';
import { setImmediate } from 'node:timers/promises';
import { requestDiagnostics } from '../middleware/requestDiagnostics.js';
import { generateWithRetry, countWithDeadline } from './geminiRequests.js';
import { estimateCost } from '../utils/tokenEstimator.js';
import { OPTIMIZE_SCHEMA, SCORE_SCHEMA, COMPARE_SCHEMA, CONVERT_SCHEMA } from '../prompts/systemPrompts.js';

process.env.GEMINI_API_KEY = 'offline-test';
const { generateJSON, generateJSONStream, generateText } = await import('./geminiService.js');
const { askQuestions, optimizePrompt, optimizePromptStream, reOptimizeStream } = await import('./optimizeService.js');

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
  const calls = mockStreams(t);
  const chunks = [];
  const pending = generateJSONStream('test', 'draft', OPTIMIZE_SCHEMA, s => chunks.push(s));
  await setImmediate();
  await calls[0].send('{"optimized":"partial');
  calls[0].fail(503);
  await assert.rejects(pending, { code: 'STREAM_INTERRUPTED' });
  assert.deepEqual(chunks, ['partial']);
  assert.equal(calls.length, 1);
});

function start(run, path = '/score') {
  const res = new EventEmitter();
  res.setHeader = () => {};
  let pending;
  requestDiagnostics({ method: 'POST', path }, res, () => { pending = run(); });
  return { res, pending };
}

// Drive real SDK parsing with a clock and a transport that can ignore abort.
function mockStreams(t) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, { signal }) => {
    const body = new ReadableStream({
      start(controller) {
        calls.push({
          signal,
          send(text) {
            const candidate = text === undefined ? {} : { content: { parts: [{ text }] } };
            controller.enqueue(Buffer.from('data: ' + JSON.stringify({ candidates: [candidate] }) + '\n\n'));
            return setImmediate(); // Let the SDK consume the event before advancing the clock.
          },
          drop(error) { controller.error(error); },
          truncate() {
            controller.enqueue(Buffer.from('data: {'));
            controller.close();
          },
          fail(status) { controller.error(Object.assign(new Error('interrupted'), { status })); },
          close() { controller.close(); },
        });
      },
    });
    return new Response(body, { headers: { 'Content-Type': 'text/event-stream' } });
  });
  return calls;
}

test('a healthy 14-second stream emits each delta once, including across a metadata-only chunk', async t => {
  const calls = mockStreams(t);
  const chunks = [];
  const pending = generateJSONStream('test', 'draft', OPTIMIZE_SCHEMA, s => chunks.push(s));
  await setImmediate();
  await calls[0].send('{"optimized":"first');
  t.mock.timers.tick(7000);
  await calls[0].send();
  t.mock.timers.tick(7000);
  assert.equal(calls[0].signal.aborted, false);
  await calls[0].send(' last"}');
  calls[0].close();
  assert.equal((await pending).optimized, 'first last');
  assert.deepEqual(chunks, ['first', ' last']);
  assert.equal(calls.length, 1);
});

test('a stalled stream without a reset callback times out once after the last chunk', async t => {
  const calls = mockStreams(t);
  const chunks = [];
  const pending = generateJSONStream('test', 'draft', OPTIMIZE_SCHEMA, s => chunks.push(s));
  await setImmediate();
  t.mock.timers.tick(6000);
  await calls[0].send('{"optimized":"partial');
  t.mock.timers.tick(9999);
  assert.equal(calls[0].signal.aborted, false);
  t.mock.timers.tick(1);
  await assert.rejects(pending, { code: 'AI_TIMEOUT', statusCode: 504 });
  assert.ok(calls[0].signal.aborted);
  assert.deepEqual(chunks, ['partial']);
  assert.equal(calls.length, 1);
});

test('a slow first chunk times out even after headers and retries without a reset', async t => {
  const calls = mockStreams(t);
  const events = [];
  const pending = generateJSONStream('test', 'draft', OPTIMIZE_SCHEMA, s => events.push(s),
    { onReset: () => events.push('reset') });
  await setImmediate();
  t.mock.timers.tick(9999);
  assert.equal(calls[0].signal.aborted, false);
  t.mock.timers.tick(1);
  await setImmediate();
  assert.ok(calls[0].signal.aborted);
  t.mock.timers.tick(1000); // First retry backoff, including jitter.
  await setImmediate();
  assert.equal(calls.length, 2);
  await calls[1].send('{"optimized":"ok"}');
  calls[1].close();
  assert.equal((await pending).optimized, 'ok');
  assert.deepEqual(events, ['ok']);
});

test('an idle retry resets the preview before the next call and ignores late text', async t => {
  const calls = mockStreams(t);
  const events = [];
  const pending = generateJSONStream('test', 'draft', OPTIMIZE_SCHEMA, s => events.push(s),
    { onReset: () => events.push('reset after ' + calls.length) });
  await setImmediate();
  await calls[0].send('{"optimized":"old');
  t.mock.timers.tick(10000);
  await setImmediate();
  t.mock.timers.tick(1000);
  await setImmediate();
  assert.equal(calls.length, 2);
  await calls[0].send(' late"}');
  calls[0].close();
  await calls[1].send('{"optimized":"new"}');
  calls[1].close();
  assert.equal((await pending).optimized, 'new');
  assert.deepEqual(events, ['old', 'reset after 1', 'new']);
});

test('fallback waits for reset and keeps streaming beyond 25 seconds while active', async t => {
  const calls = mockStreams(t);
  const events = [];
  const pending = generateJSONStream('test', 'draft', OPTIMIZE_SCHEMA, s => events.push(s), {
    includeModel: true,
    async onReset() {
      await new Promise(resolve => setTimeout(resolve, 100));
      events.push('reset');
    },
  });
  await setImmediate();
  await calls[0].send('{"optimized":"old');
  calls[0].fail(404);
  await setImmediate();
  assert.equal(calls.length, 1);
  t.mock.timers.tick(100);
  await setImmediate();
  assert.equal(calls.length, 2);
  for (const text of ['{"optimized":"new', ' and', ' improved', '"}']) {
    t.mock.timers.tick(7000);
    await calls[1].send(text);
  }
  calls[1].close();
  assert.equal((await pending).model, 'gemini-3.8-flash');
  assert.deepEqual(events, ['old', 'reset', 'new', ' and', ' improved']);
});

test('stream activity cannot extend the overall request deadline', async t => {
  const calls = mockStreams(t);
  const { res, pending } = start(() => generateJSONStream('test', 'draft', OPTIMIZE_SCHEMA, () => {}));
  await setImmediate();
  for (let i = 0; i < 6; i++) {
    t.mock.timers.tick(9000);
    await calls[0].send();
  }
  assert.equal(calls[0].signal.aborted, false);
  t.mock.timers.tick(1000);
  await assert.rejects(pending, { code: 'AI_TIMEOUT' });
  assert.ok(calls[0].signal.aborted);
  assert.equal(calls.length, 1);
  res.emit('finish');
});

test('non-streaming generation accepts a 30-second reply without retrying', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const fetch = t.mock.method(globalThis, 'fetch', () => new Promise(resolve => {
    setTimeout(() => resolve(geminiResponse(false, '{"optimized":"complete"}')), 30000);
  }));
  const pending = generateJSON('test', 'draft', OPTIMIZE_SCHEMA);
  await setImmediate();
  t.mock.timers.tick(30000);
  assert.equal((await pending).optimized, 'complete');
  assert.equal(fetch.mock.callCount(), 1);
});

test('a hung non-streaming primary leaves the fallback at least 20 seconds of the request', async t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 0 });
  t.mock.method(performance, 'now', () => Date.now());
  const calls = [];
  const { res, pending } = start(() => {
    t.mock.timers.tick(3000); // Request processing before generation.
    return generateWithRetry((model, signal) => {
      calls.push({ model, signal, started: Date.now() });
      if (model === 'primary') return new Promise(() => {}); // Ignores abort.
      return new Promise(resolve => setTimeout(() => resolve('complete'), 20000));
    }, 'primary');
  });

  t.mock.timers.tick(31000);
  await setImmediate();
  assert.deepEqual(calls.map(c => c.model), ['primary', 'gemini-3.8-flash']);
  assert.ok(calls[0].signal.aborted);
  assert.ok(55000 - calls[1].started >= 20000);
  t.mock.timers.tick(20000);
  assert.equal(await pending, 'complete');
  assert.equal(calls[1].signal.aborted, false);
  res.emit('finish');
});

test('a transient failure skips backoff that would consume the fallback reserve', async t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 0 });
  t.mock.method(performance, 'now', () => Date.now());
  const calls = [];
  const { res, pending } = start(() => generateWithRetry(async model => {
    calls.push(model);
    if (model === 'primary') {
      t.mock.timers.tick(33900);
      throw { status: 503 };
    }
    return 'fallback';
  }, 'primary'));
  await setImmediate();
  assert.deepEqual(calls, ['primary', 'gemini-3.8-flash']);
  assert.equal(await pending, 'fallback');
  res.emit('finish');
});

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
  await setImmediate();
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

function assertNoSamplingParams(config) {
  for (const key of ['temperature', 'topP', 'topK']) {
    assert.ok(!Object.hasOwn(config, key), 'Unexpected sampling parameter: ' + key);
  }
}

test('plain text omits sampling overrides for Gemini 3 and later and preserves legacy temperature', async t => {
  const sent = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    sent.push((await new Request(url, init).json()).generationConfig);
    return geminiResponse(false, 'ok');
  });
  await generateText('test', 'draft');
  assertNoSamplingParams(sent.at(-1));
  for (const model of ['gemini-3-pro', 'models/gemini-4.1-flash', 'gemini-10-flash']) {
    await generateText('test', 'draft', { model, temperature: 0.2, topP: 0.9, topK: 20 });
    assertNoSamplingParams(sent.at(-1));
  }
  await generateText('test', 'draft', { model: 'gemini-2.5-flash' });
  assert.equal(sent.at(-1).temperature, 0.4);
  await generateText('test', 'draft', { model: 'gemini-2.5-flash', temperature: 0 });
  assert.equal(sent.at(-1).temperature, 0);
});

for (const stream of [false, true]) {
  const kind = stream ? 'streaming JSON' : 'JSON';
  const generate = options => stream
    ? generateJSONStream('test', 'draft', OPTIMIZE_SCHEMA, () => {}, options)
    : generateJSON('test', 'draft', OPTIMIZE_SCHEMA, options);

  test(kind + ' keeps thinking levels and omits sampling parameters on primary and fallback', async t => {
    const sent = [];
    t.mock.method(globalThis, 'fetch', async (url, init) => {
      const { generationConfig } = await new Request(url, init).json();
      sent.push(generationConfig);
      if (sent.length === 1) return Response.json({ error: { code: 404 } }, { status: 404 });
      return geminiResponse(stream, '{"optimized":"better","explanation":"shorter"}');
    });

    const result = await generate({ temperature: 0.2, topP: 0.9, topK: 20 });
    assert.equal(result.optimized, 'better');
    sent.forEach(assertNoSamplingParams);
    assert.deepEqual(sent.map(config => [config.thinkingConfig, config.maxOutputTokens]), [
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

      const input = { prompt: kind + (fallback ? ' via fallback' : ' direct'), mode: 'clarity', strength: 'light', iteration: 2 };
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

test('a drop before preview text retries without resetting the client', async t => {
  const calls = mockStreams(t);
  const events = [];
  const pending = generateJSONStream('test', 'draft', OPTIMIZE_SCHEMA, text => events.push(text),
    { onReset: () => events.push('reset') });
  await setImmediate();
  await calls[0].send('{"optimized":"');
  calls[0].drop(new TypeError('terminated'));
  await setImmediate();
  t.mock.timers.tick(1000);
  await setImmediate();
  assert.equal(calls.length, 2);
  await calls[1].send('{"optimized":"done"}');
  calls[1].close();
  assert.equal((await pending).optimized, 'done');
  assert.deepEqual(events, ['done']);
});

test('drops after text reset before every retry and before switching models', async t => {
  const calls = mockStreams(t);
  const events = [];
  const pending = generateJSONStream('test', 'draft', OPTIMIZE_SCHEMA, text => events.push(text), {
    includeModel: true,
    onReset: () => events.push('reset after ' + calls.length),
  });
  await setImmediate();
  for (let i = 0; i < 3; i++) {
    await calls[i].send('{"optimized":"partial');
    if (i === 0) calls[i].truncate();
    else calls[i].drop(Object.assign(new Error('socket closed'), { code: 'ECONNRESET' }));
    await setImmediate();
    if (i < 2) t.mock.timers.tick(1500);
    await setImmediate();
    assert.equal(calls.length, i + 2);
  }
  await calls[3].send('{"optimized":"complete"}');
  calls[3].close();
  assert.equal((await pending).model, 'gemini-3.8-flash');
  assert.deepEqual(events, ['partial', 'reset after 1', 'partial', 'reset after 2', 'partial', 'reset after 3', 'complete']);
});

test('a dropped stream without reset support cannot replay visible text', async t => {
  const calls = mockStreams(t);
  const pending = generateJSONStream('test', 'draft', OPTIMIZE_SCHEMA, () => {});
  await setImmediate();
  await calls[0].send('{"optimized":"partial');
  calls[0].drop(new TypeError('terminated'));
  await assert.rejects(pending, { code: 'STREAM_INTERRUPTED' });
  assert.equal(calls.length, 1);
});

function mockRewrites(t, rewrites) {
  const bodies = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    const request = new Request(url, init);
    if (request.url.includes(':countTokens')) return Response.json({ totalTokens: 10 });
    bodies.push(await request.json());
    const rewrite = rewrites[bodies.length - 1];
    if (!rewrite) return Response.json({ error: { code: 400 } }, { status: 400 });
    return geminiResponse(request.url.includes('stream'), JSON.stringify({ optimized: rewrite, explanation: 'e' }));
  });
  return bodies;
}

const thinkingOf = body => body.generationConfig.thinkingConfig.thinkingLevel;
const systemOf = body => JSON.stringify(body.systemInstruction);
const sentTo = body => JSON.stringify(body.contents);

test('each mode starts at its own strength when none is sent', async t => {
  const bodies = mockRewrites(t, ['a', 'b', 'c', 'd']);
  const clarity = await optimizePrompt({ prompt: 'default strength', mode: 'clarity' });
  const concise = await optimizePrompt({ prompt: 'default strength', mode: 'concise' });
  const tone = await optimizePrompt({ prompt: 'default strength', mode: 'tone', toneStyle: 'formal' });
  assert.deepEqual([clarity.strength, concise.strength, tone.strength], ['strong', 'light', 'light']);
  // Strong uses a second pass, Light does not.
  assert.deepEqual(bodies.map(thinkingOf), ['MEDIUM', 'MEDIUM', 'MINIMAL', 'MINIMAL']);
  assert.deepEqual([clarity.review, concise.review], ['improved', undefined]);
});

test('Max thinks harder on the draft and gets one review', async t => {
  const bodies = mockRewrites(t, ['draft', 'final', 'never']);
  const result = await optimizePrompt({ prompt: 'max strength', mode: 'concise', strength: 'max' });
  assert.equal(bodies.length, 2);
  assert.deepEqual(bodies.map(thinkingOf), ['HIGH', 'MEDIUM']);
  assert.equal(bodies[0].generationConfig.maxOutputTokens, 32768);
  assert.match(systemOf(bodies[0]), /STRENGTH: MAX/);
  assert.equal(result.optimized, 'final');
});

test('the review sees the draft and swaps in only after it is complete', async t => {
  const bodies = mockRewrites(t, ['first draft', 'better version']);
  const events = [];
  const result = await optimizePromptStream({ prompt: 'swap check', mode: 'clarity' },
    text => events.push(text), { onReset: () => events.push('reset'), onReview: () => events.push('review') });
  assert.equal(result.optimized, 'better version');
  assert.match(sentTo(bodies[1]), /swap check.*DRAFT:.*first draft/);
  assert.match(systemOf(bodies[1]), /SECOND PASS/);
  assert.deepEqual(events, ['first draft', 'review']);
});

test('the review is told which details the draft lost', async t => {
  const bodies = mockRewrites(t, ['Plan a trip', 'Plan a trip for Rs 12,000 over 15 days']);
  const result = await optimizePrompt({ prompt: 'trip, 12000 rupees, 15 days', mode: 'clarity' });
  assert.equal(result.optimized, 'Plan a trip for Rs 12,000 over 15 days');
  assert.match(sentTo(bodies[1]), /LEFT OUT.*12000.*15/);
});

test('a review that loses a detail, or makes a concise prompt longer, is not used', async t => {
  mockRewrites(t, ['Write 250 words', 'Write an essay', 'Short', 'Much longer than before']);
  const lost = await optimizePrompt({ prompt: 'essay of 250 words', mode: 'clarity' });
  assert.deepEqual([lost.optimized, lost.review], ['Write 250 words', 'kept']);
  const longer = await optimizePrompt({ prompt: 'shorten this', mode: 'concise', strength: 'strong' });
  assert.deepEqual([longer.optimized, longer.review], ['Short', 'kept']);
});

test('a failed review keeps the draft and lets the next try review again', async t => {
  const rewrites = ['draft', undefined, 'second draft', 'final'];
  mockRewrites(t, rewrites);
  const input = { prompt: 'failed review', mode: 'clarity' };
  const first = await optimizePrompt(input);
  assert.deepEqual([first.optimized, first.review], ['draft', 'skipped']);
  const second = await optimizePrompt(input);
  assert.deepEqual([second.optimized, second.review], ['final', 'improved']);
  assert.equal((await optimizePrompt(input)).optimized, 'final');
});

test('Light runs again only to restore lost details', async t => {
  const bodies = mockRewrites(t, ['Use 250 words', 'Short essay', 'Essay, 300 words']);
  const run = prompt => optimizePrompt({ prompt, mode: 'clarity', strength: 'light' });
  assert.equal((await run('essay 250 words')).optimized, 'Use 250 words');
  assert.equal(bodies.length, 1);
  assert.equal((await run('essay 300 words')).optimized, 'Essay, 300 words');
  assert.equal(bodies.length, 3);
  assert.doesNotMatch(systemOf(bodies[0]), /EXPERT PLAYBOOKS/);
});

test('Re-optimize is one call and ignores old answers', async t => {
  const bodies = mockRewrites(t, ['refined', 'never']);
  const result = await reOptimizeStream({
    prompt: 'refine once', mode: 'clarity', iteration: 2, answers: [{ question: 'q', answer: 'secret answer' }],
  }, () => {});
  assert.equal(result.optimized, 'refined');
  assert.equal(bodies.length, 1);
  assert.doesNotMatch(sentTo(bodies[0]), /secret answer/);
});

test('answers are requirements, are checked for loss and change the cached result', async t => {
  const bodies = mockRewrites(t, ['A quiz', 'A quiz for 45 students', 'plain', 'plain reviewed']);
  const input = { prompt: 'make a quiz', mode: 'clarity' };
  const answered = await optimizePrompt({ ...input, answers: [{ question: 'How many?', answer: '45 students' }] });
  assert.equal(answered.optimized, 'A quiz for 45 students');
  assert.match(systemOf(bodies[0]), /From your answers:/);
  assert.match(sentTo(bodies[0]), /45 students/);
  assert.match(sentTo(bodies[1]), /LEFT OUT.*45/);
  assert.equal((await optimizePrompt(input)).optimized, 'plain reviewed');
  assert.doesNotMatch(systemOf(bodies[2]), /From your answers:/);
});

test('the review is skipped when too little time is left, and optimizing gets 75 seconds', async t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 0 });
  t.mock.method(performance, 'now', () => Date.now());
  for (const [elapsed, calls] of [[54000, 1], [50000, 2]]) {
    let sent = 0;
    t.mock.method(globalThis, 'fetch', async url => {
      if (String(url.url ?? url).includes(':countTokens')) return Response.json({ totalTokens: 10 });
      sent++;
      return geminiResponse(true, JSON.stringify({ optimized: 'v' + sent, explanation: 'e' }));
    });
    const { res, pending } = start(() => optimizePromptStream(
      { prompt: 'late ' + elapsed, mode: 'clarity' },
      // The draft arrives late in the request.
      () => { const end = Date.now() + elapsed; t.mock.timers.setTime(end); }, {}
    ), '/optimize');
    const result = await pending;
    assert.equal(sent, calls);
    assert.equal(result.optimized, 'v' + calls);
    res.emit('finish');
  }
});

test('a stalled review gives up in time and returns the draft', async t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 0 });
  t.mock.method(performance, 'now', () => Date.now());
  let sent = 0;
  t.mock.method(globalThis, 'fetch', async url => {
    if (String(url.url ?? url).includes(':countTokens')) return Response.json({ totalTokens: 10 });
    return ++sent === 1 ? geminiResponse(true, '{"optimized":"draft","explanation":"e"}') : new Promise(() => {});
  });
  const { res, pending } = start(() => optimizePromptStream({ prompt: 'stalled review', mode: 'clarity' }, () => {}, {}), '/optimize');
  while (sent < 2) await setImmediate();
  for (let i = 0; i < 40; i++) {
    t.mock.timers.tick(1000);
    await setImmediate();
  }
  const result = await pending;
  assert.deepEqual([result.optimized, result.review], ['draft', 'skipped']);
  res.emit('finish');
});

test('questions are cleaned, limited and may be empty', async t => {
  const replies = [
    { questions: [
      { question: ' Who is it for? ', why: ' Sets the level ', options: ['Kids', 'Kids', ' ', 'Adults', 'Teens', 'Teachers', 'Extra'] },
      { question: '', options: ['x'] }, { question: 'Two?', options: 'bad' }, { question: 'Three?', options: [] },
      { question: 'Four?', options: [] },
    ] },
    { questions: [] },
  ];
  const bodies = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    bodies.push(await new Request(url, init).json());
    return geminiResponse(true, JSON.stringify(replies[bodies.length - 1]));
  });
  const { questions } = await askQuestions({ prompt: 'make an app', mode: 'clarity', context: 'for school' });
  assert.deepEqual(questions, [
    { question: 'Who is it for?', why: 'Sets the level', options: ['Kids', 'Adults', 'Teens', 'Teachers'] },
    { question: 'Two?', why: '', options: [] }, { question: 'Three?', why: '', options: [] },
  ]);
  assert.match(sentTo(bodies[0]), /for school.*make an app/);
  assert.equal(thinkingOf(bodies[0]), 'MEDIUM');
  assert.deepEqual(await askQuestions({ prompt: 'clear prompt', mode: 'clarity' }), { questions: [] });
});
