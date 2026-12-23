import assert from 'node:assert/strict';
import test from 'node:test';
import { generateWithRetry, countWithDeadline } from './geminiRequests.js';

for (const [status, code] of [[400, 'BAD_REQUEST'], [401, 'AUTH_ERROR'], [403, 'AUTH_ERROR']]) {
  test(`stops after one request for HTTP ${status}`, async () => {
    const calls = [];
    await assert.rejects(generateWithRetry(async model => {
      calls.push(model);
      throw { status };
    }, 'primary'), { code });
    assert.deepEqual(calls, ['primary']);
  });
}

test('uses the final provider error when fallback fails', async () => {
  const calls = [];
  await assert.rejects(generateWithRetry(async model => {
    calls.push(model);
    throw { status: model === 'primary' ? 404 : 504 };
  }, 'primary'), { code: 'AI_TIMEOUT', statusCode: 504 });
  assert.deepEqual(calls, ['primary', 'gemini-3.8-flash']);
});

test('recovers from a transient error on the primary model', async () => {
  let calls = 0;
  const result = await generateWithRetry(async () => {
    if (++calls === 1) throw { status: 503 };
    return 'ok';
  }, 'primary');
  assert.equal(result, 'ok');
  assert.equal(calls, 2);
});

test('keeps an exact token count when the provider responds', async () => {
  const models = { countTokens: async () => ({ totalTokens: 9 }) };
  assert.equal(await countWithDeadline(models, 'primary', 'hello'), 9);
});

test('aborts a stalled count and returns an estimate even if the SDK never settles', async () => {
  let signal;
  const models = { countTokens({ config }) {
    signal = config.abortSignal;
    return new Promise(() => {});
  } };
  assert.equal(await countWithDeadline(models, 'primary', 'hello'), 2);
  assert.equal(signal.aborted, true);
});

test('falls back once after three overloaded primary attempts', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const calls = [];
  const pending = generateWithRetry(async model => {
    calls.push(model);
    if (model === 'primary') throw { status: 429 };
    return 'fallback result';
  }, 'primary');
  for (let i = 0; i < 2; i++) {
    for (let j = 0; j < 5; j++) await Promise.resolve();
    t.mock.timers.tick(10000);
  }
  assert.equal(await pending, 'fallback result');
  assert.deepEqual(calls, ['primary', 'primary', 'primary', 'gemini-3.8-flash']);
});

test('statusless fetch failures retry and fall back once with safe diagnostics', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const entries = [];
  t.mock.method(console, 'warn', line => entries.push(JSON.parse(line)));
  const calls = [];
  const pending = generateWithRetry(async model => {
    calls.push(model);
    if (calls.length === 1) throw new TypeError('fetch failed');
    if (calls.length === 2) throw new TypeError('fetch failed', { cause: { code: 'UND_ERR_SOCKET', message: 'private' } });
    if (calls.length === 3) throw new Error('Incomplete JSON segment');
    return 'ok';
  }, 'primary');
  for (let i = 0; i < 2; i++) {
    await new Promise(resolve => setImmediate(resolve));
    t.mock.timers.tick(1500);
  }
  assert.equal(await pending, 'ok');
  assert.deepEqual(calls, ['primary', 'primary', 'primary', 'gemini-3.8-flash']);
  assert.deepEqual(entries.map(e => e.errorCode), ['FETCH_FAILED', 'UND_ERR_SOCKET', 'INCOMPLETE_JSON_SEGMENT']);
  assert.equal(entries[1].errorName, 'TypeError');
  assert.ok(!JSON.stringify(entries).includes('private'));
});

test('cancellations, invalid requests and programming errors never retry or leak details', async t => {
  const entries = [];
  t.mock.method(console, 'warn', line => entries.push(JSON.parse(line)));
  for (const error of [
    new DOMException('terminated', 'AbortError'),
    Object.assign(new Error('fetch failed'), { status: 400 }),
    new TypeError('fetch failed', { cause: { code: 'ERR_INVALID_URL' } }),
    new TypeError('Cannot read properties of undefined'),
    new SyntaxError('Unexpected token'),
    { name: 'private name', code: 'private code', message: 'private data' },
  ]) {
    let calls = 0;
    await assert.rejects(generateWithRetry(async () => { calls++; throw error; }, 'primary'));
    assert.equal(calls, 1);
  }
  assert.ok(!JSON.stringify(entries).includes('private'));
});

test('a client callback error cannot trigger another provider call', async () => {
  let calls = 0;
  await assert.rejects(generateWithRetry((model, signal, emit) => {
    calls++;
    emit('partial');
  }, 'primary', undefined, {
    onChunk() { throw new TypeError('fetch failed'); },
    onReset() { assert.fail('unexpected reset'); },
  }), { code: 'STREAM_INTERRUPTED' });
  assert.equal(calls, 1);
});
