import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { buildConvertedJSON, buildApiCode } from './convertBuilders.js';

const TRICKY_PROMPT = [
  'Say "hello" and \'hi\' with path C:\\Users\\dev\\notes.txt',
  'Keep `inline code` and ${process.exit(1)} untouched.',
  'Hindi: नमस्ते दुनिया — कृपया इस संदेश को जस का तस रखें।',
].join('\n');

test('buildConvertedJSON produces valid 2-space indented JSON without invented parameters', () => {
  const system = 'Answer clearly with "precision"\\care\nUse `examples` — हिंदी में भी।';
  const jsonText = buildConvertedJSON(system, TRICKY_PROMPT);

  assert.equal(jsonText.startsWith('```'), false);
  const parsed = JSON.parse(jsonText);

  assert.deepEqual(Object.keys(parsed).sort(), ['messages', 'system']);
  assert.equal(parsed.system, system);
  assert.deepEqual(parsed.messages, [{ role: 'user', content: TRICKY_PROMPT }]);
  assert.equal(jsonText, JSON.stringify(parsed, null, 2));
  assert.equal('temperature' in parsed, false);
  assert.equal('max_tokens' in parsed, false);
  assert.equal('parameters' in parsed, false);
});

test('buildApiCode builds valid JS using fetch, env key, YOUR_MODEL_NAME, JSON.stringify escaping, and error handling', async () => {
  const system = 'Be precise "always" \\ check\n`ticks` ${boom} हिंदी';
  const code = buildApiCode(system, TRICKY_PROMPT);

  // Full syntax validation.
  const script = new vm.Script(code, { filename: 'generated-api.js' });
  assert.match(code, /\bfetch\(/);
  assert.match(code, /process\.env\.GEMINI_API_KEY/);
  assert.match(code, /YOUR_MODEL_NAME/);
  assert.match(code, /if \(!response\.ok\)/);
  assert.doesNotMatch(code, /temperature|max_tokens|maxOutputTokens/);
  assert.ok(code.includes(JSON.stringify(TRICKY_PROMPT)));
  assert.ok(code.includes(JSON.stringify(system)));

  // Execute in an isolated context with mocked fetch to confirm verbatim payload & no injection.
  let capturedUrl;
  let capturedInit;
  const logs = [];
  const errors = [];
  const fakeProcess = { env: { GEMINI_API_KEY: 'test-key' }, exitCode: 0 };

  script.runInNewContext({
    process: fakeProcess,
    encodeURIComponent,
    console: { log: (m) => logs.push(m), error: (...a) => errors.push(a.join(' ')) },
    fetch: async (url, init) => {
      capturedUrl = url;
      capturedInit = init;
      return {
        ok: true,
        json: async () => ({ candidates: [{ content: { parts: [{ text: 'ok' }] } }] }),
      };
    },
  });

  await new Promise((resolve) => setImmediate(resolve));
  assert.match(capturedUrl, /YOUR_MODEL_NAME:generateContent$/);
  assert.equal(capturedInit.headers['x-goog-api-key'], 'test-key');
  const sentBody = JSON.parse(capturedInit.body);
  assert.equal(sentBody.systemInstruction.parts[0].text, system);
  assert.equal(sentBody.contents[0].parts[0].text, TRICKY_PROMPT);
  assert.deepEqual(logs, ['ok']);
  assert.deepEqual(errors, []);
  assert.equal(fakeProcess.exitCode, 0);

  // Confirm missing API key throws cleanly.
  assert.throws(() => {
    script.runInNewContext({
      process: { env: {}, exitCode: 0 },
      encodeURIComponent,
      console: { log() {}, error() {} },
      fetch: async () => { throw new Error('Should not fetch'); },
    });
  }, /GEMINI_API_KEY/);

  // Confirm non-OK HTTP responses are handled without crashing.
  const failingProcess = { env: { GEMINI_API_KEY: 'test-key' }, exitCode: 0 };
  const failingErrors = [];
  script.runInNewContext({
    process: failingProcess,
    encodeURIComponent,
    console: { log() {}, error: (...a) => failingErrors.push(a.join(' ')) },
    fetch: async () => ({
      ok: false,
      status: 500,
      text: async () => 'server boom',
    }),
  });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(failingProcess.exitCode, 1);
  assert.match(failingErrors[0], /500.*server boom/);
});
