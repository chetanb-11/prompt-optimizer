import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateCost, MODEL_INFO } from './costEstimator.js';

test('Flash 3.8 model labels and estimates roll over together on January 1 UTC', t => {
  const model = MODEL_INFO.find(entry => entry.id === 'gemini-3.8-flash');
  const estimate = () => estimateCost(1_000_000, 1_000_000, model.id);
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-31T23:59:59.999Z') });
  assert.deepEqual([model.input, model.output], ['$0.75', '$3.75']);
  assert.deepEqual(estimate(), { input: '$0.7500', output: '$3.7500', total: '$4.5000' });
  t.mock.timers.tick(1);
  assert.deepEqual([model.input, model.output], ['$1.50', '$7.50']);
  assert.deepEqual(estimate(), { input: '$1.5000', output: '$7.5000', total: '$9.0000' });
  assert.equal(estimateCost(1_000_000, 1_000_000).total, '$2.8000');
});
