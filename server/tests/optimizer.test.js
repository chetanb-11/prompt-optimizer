import test from 'node:test';
import assert from 'node:assert/strict';
import { Script } from 'node:vm';
import { GoogleGenAI } from '@google/genai';
import compare from '../src/routes/compare.js';
import optimize from '../src/routes/optimize.js';
import score from '../src/routes/score.js';
import convert from '../src/routes/convert.js';
import chain from '../src/routes/chain.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { generateJSON } from '../src/services/geminiService.js';
import { optimizedTextDecoder } from '../src/services/optimizedTextDecoder.js';
import { estimateCost, roughTokenCount } from '../src/utils/tokenEstimator.js';
import { comparePrompts } from '../src/services/compareService.js';

process.env.GEMINI_API_KEY = 'offline-test';
const models = Object.getPrototypeOf(new GoogleGenAI({ apiKey: 'offline-test' }).models);

// Exercise the Express router, validation and error response without a network listener.
function post(router, url, body) {
  return new Promise((resolve, reject) => {
    const req = { method: 'POST', url, body, query: {} };
    const res = {
      statusCode: 200,
      status(code) { this.statusCode = code; return this; },
      json(data) { resolve({ status: this.statusCode, data }); },
    };
    router.handle(req, res, error => {
      if (!error) return reject(new Error('Route did not respond'));
      errorHandler(error, req, res, reject);
    });
  });
}

test('invalid requests fail before reaching Gemini', async t => {
  const gemini = t.mock.method(models, 'generateContentInternal', () => { throw Error('Unexpected call'); });
  for (const [router, path, body] of [
    [compare, '/', { prompt: 'test', variants: 2.5 }],
    [chain, '/', { prompt: 'test', steps: ['clarity', 'unknown'] }],
    [chain, '/', { prompt: 'test', steps: [] }],
    [chain, '/', { prompt: 'test', steps: Array(6).fill('clarity') }],
    [optimize, '/', { prompt: ' ', mode: 'clarity' }],
    [optimize, '/iterate', { prompt: 'test', mode: 'tone', iteration: 1 }],
    [score, '/', { prompt: 'x'.repeat(50001) }],
    [convert, '/', { prompt: 'test', format: 'unknown' }],
  ]) {
    const response = await post(router, path, body);
    assert.equal(response.status, 400);
    assert.equal(response.data.code, 'VALIDATION_ERROR');
    if (router === compare) assert.match(response.data.message, /variants.*whole number/);
  }
  assert.equal(gemini.mock.callCount(), 0);
});

test('compare defaults and clamps whole counts, trims input and quotes user data', async t => {
  const requests = [];
  t.mock.method(models, 'generateContentInternal', async params => {
    requests.push(params);
    return { text: '{"variants":[]}' };
  });
  for (const [variants, expected] of [[undefined,3], [0,2], [4,4], [7,5]]) {
    const response = await post(compare, '/', { prompt: '  test """  ', variants });
    assert.equal(response.status, 200);
    assert.match(requests.at(-1).contents, new RegExp('CREATE ' + expected + ' VARIANTS'));
    assert.equal(JSON.parse(requests.at(-1).contents.split('\n')[1]), 'test """');
  }
});

test('compare accepts explicit tones, maps legacy tone to tone_formal, and rejects unknown modes', async t => {
  const requests = [];
  t.mock.method(models, 'generateContentInternal', async params => {
    requests.push(params);
    return { text: '{"variants":[{"id":"A","optimized":"ok","explanation":"ok","approach":"Structured"}]}' };
  });

  const invalid = await post(compare, '/', { prompt: 'test', mode: 'casual' });
  assert.equal(invalid.status, 400);
  assert.equal(invalid.data.code, 'VALIDATION_ERROR');
  await assert.rejects(comparePrompts({ prompt: 'test', mode: 'casual' }), {
    code: 'INVALID_MODE',
    statusCode: 400,
  });
  assert.equal(requests.length, 0);

  for (const [mode, expectedMode, expectedPhrase] of [
    ['tone', 'tone_formal', /formal, professional/i],
    ['tone_formal', 'tone_formal', /formal, professional/i],
    ['tone_technical', 'tone_technical', /precise technical/i],
    ['tone_creative', 'tone_creative', /vivid, creative, engaging/i],
  ]) {
    const response = await post(compare, '/', { prompt: 'Summarize "Q4\\results"\n`now`\nनमस्ते', mode });
    assert.equal(response.status, 200);
    assert.equal(response.data.mode, expectedMode);
    const systemText = String(requests.at(-1).config?.systemInstruction ?? '');
    assert.match(systemText, expectedPhrase);
    assert.match(systemText, /TONE REQUIREMENT: Every single variant must be written strictly/);
    assert.equal(JSON.parse(requests.at(-1).contents.split('\n')[1]), 'Summarize "Q4\\results"\n`now`\nनमस्ते');
  }
});

test('convert json requests only system and user, preserves original prompt, and omits parameters', async t => {
  const trickyPrompt = 'Quote "hi" \\ path\nLine 2 with `code` and नमस्ते दुनिया';
  let sentSchema;
  t.mock.method(models, 'generateContentInternal', async params => {
    sentSchema = params.config?.responseJsonSchema;
    return { text: JSON.stringify({ system: 'You are a concise assistant.', user: 'AI rewrote this!' }) };
  });

  const response = await post(convert, '/', { prompt: trickyPrompt, format: 'json' });
  assert.equal(response.status, 200);
  assert.deepEqual(Object.keys(sentSchema.properties).sort(), ['system', 'user']);
  assert.deepEqual(sentSchema.required, ['system', 'user']);

  const parsed = JSON.parse(response.data.converted);
  assert.deepEqual(parsed, {
    system: 'You are a concise assistant.',
    messages: [{ role: 'user', content: trickyPrompt }],
  });
  assert.equal(response.data.converted, JSON.stringify(parsed, null, 2));
});

test('convert api returns syntactically valid fetch template preserving original prompt', async t => {
  const trickyPrompt = 'Quote "hi" \\ path\nLine 2 with `code` and नमस्ते दुनिया';
  let sentSchema;
  t.mock.method(models, 'generateContentInternal', async params => {
    sentSchema = params.config?.responseJsonSchema;
    return { text: JSON.stringify({ system: 'System rule', user: 'Changed by model' }) };
  });

  const response = await post(convert, '/', { prompt: trickyPrompt, format: 'api' });
  assert.equal(response.status, 200);
  assert.deepEqual(Object.keys(sentSchema.properties).sort(), ['system', 'user']);
  assert.deepEqual(sentSchema.required, ['system', 'user']);

  const code = response.data.converted;
  new Script(code);
  assert.match(code, /\bfetch\(/);
  assert.match(code, /process\.env\.GEMINI_API_KEY/);
  assert.match(code, /YOUR_MODEL_NAME/);
  assert.match(code, /if \(!response\.ok\)/);
  assert.ok(code.includes(JSON.stringify(trickyPrompt)));
  assert.doesNotMatch(code, /temperature|max_tokens|maxOutputTokens/);
});

test('score computes overall on the server from 30/30/25/15 weights', async t => {
  let sentSchema;
  t.mock.method(models, 'generateContentInternal', async params => {
    sentSchema = params.config?.responseJsonSchema;
    return {
      text: JSON.stringify({
        scores: {
          clarity: { score: 8, feedback: 'clear' },
          specificity: { score: 6, feedback: 'specific enough' },
          completeness: { score: 7, feedback: 'mostly complete' },
          tokenEfficiency: { score: 9, feedback: 'compact' },
        },
        overall: 1.1, // Must be ignored in favor of server calculation.
        suggestions: ['Add an output example'],
      }),
    };
  });
  t.mock.method(models, 'countTokens', async () => ({ totalTokens: 12 }));

  const response = await post(score, '/', { prompt: 'Explain "recursion" \\ stack\n`base`\nनमस्ते' });
  assert.equal(response.status, 200);
  assert.equal('overall' in sentSchema.properties, false);
  assert.deepEqual(sentSchema.required, ['scores', 'suggestions']);
  // (8*30 + 6*30 + 7*25 + 9*15) / 100 = (240 + 180 + 175 + 135) / 100 = 7.3
  assert.equal(response.data.overall, 7.3);
  assert.equal(response.data.tokenCount, 12);
});

test('permanent errors and pre-aborted requests stop immediately', async t => {
  let status = 400;
  const call = t.mock.method(models, 'generateContentInternal', async () => { throw Object.assign(Error(), { status }); });
  for (status of [400,403]) {
    await assert.rejects(generateJSON('system','prompt',{}), {statusCode:status});
  }
  await assert.rejects(generateJSON('system','prompt',{}, {signal:AbortSignal.abort()}), {name:'AbortError'});
  assert.equal(call.mock.callCount(), 2);
});

test('transient errors back off before falling back after three primary attempts', async t => {
  const attempts = [];
  const thinkingBudgets = [];
  const times = [];
  t.mock.method(models, 'generateContentInternal', async ({model, config}) => {
    attempts.push(model);
    thinkingBudgets.push(config?.thinkingConfig?.thinkingBudget);
    times.push(performance.now());
    if (attempts.length < 4) throw Object.assign(Error(), {status:attempts.length % 2 ? 429 : 503});
    return {text:'{"ok":true}'};
  });
  assert.deepEqual(await generateJSON('system','prompt',{}), {ok:true});
  assert.deepEqual(attempts, ['gemini-3.5-flash-lite', 'gemini-3.5-flash-lite', 'gemini-3.5-flash-lite', 'gemini-3.8-flash']);
  assert.equal(thinkingBudgets[0], undefined);
  assert.ok(times[1] - times[0] >= 350);
});

test('decoded deltas preserve escaped text across single-character chunks', () => {
  const value = 'Line one\n"quoted" 😀';
  const raw = JSON.stringify({explanation:'ignore', optimized:value});
  const decode = optimizedTextDecoder();
  assert.equal(raw.split('').map(decode).join(''), value);
});

test('rough token and model cost estimates', () => {
  assert.equal(roughTokenCount(''), 0);
  assert.equal(roughTokenCount('12345'), 2);
  assert.equal(estimateCost(1000000,1000000,'gemini-2.5-flash').totalCost, '$2.800000');
  assert.equal(estimateCost(1000000,1000000).model, 'gemini-3.5-flash-lite');
  assert.equal(estimateCost(1000000,1000000).totalCost, '$2.800000');
});

test('Flash 3.8 pricing changes at the start of 2027 UTC without a restart', t => {
  const model = 'gemini-3.8-flash';
  const estimate = () => estimateCost(1_000_000, 1_000_000, model);
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-31T23:59:59.999Z') });
  assert.deepEqual(estimate(), {
    model, inputCost: '$0.750000', outputCost: '$3.750000', totalCost: '$4.500000',
  });
  t.mock.timers.tick(1);
  assert.deepEqual(estimate(), {
    model, inputCost: '$1.500000', outputCost: '$7.500000', totalCost: '$9.000000',
  });
  assert.equal(estimateCost(1_000_000, 1_000_000).totalCost, '$2.800000');
});
