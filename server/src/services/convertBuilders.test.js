import test from 'node:test';
import assert from 'node:assert/strict';
import { buildConvertedJSON } from './convertBuilders.js';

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
