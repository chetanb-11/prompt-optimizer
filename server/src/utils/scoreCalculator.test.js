import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateOverallScore, SCORE_WEIGHTS } from './scoreCalculator.js';

function makeScores(clarity, specificity, completeness, tokenEfficiency) {
  return {
    clarity: { score: clarity, feedback: '' },
    specificity: { score: specificity, feedback: '' },
    completeness: { score: completeness, feedback: '' },
    tokenEfficiency: { score: tokenEfficiency, feedback: '' },
  };
}

test('calculateOverallScore applies exact 30/30/25/15 weights and rounds to 1 decimal', () => {
  assert.deepEqual(SCORE_WEIGHTS, {
    clarity: 30,
    specificity: 30,
    completeness: 25,
    tokenEfficiency: 15,
  });
  assert.equal(calculateOverallScore(makeScores(3, 2, 2, 8)), 3.2);
  assert.equal(calculateOverallScore(makeScores(7, 8, 6, 5)), 6.8);
  assert.equal(calculateOverallScore(makeScores(10, 10, 10, 10)), 10);
  assert.equal(calculateOverallScore(makeScores(1, 1, 1, 1)), 1);
  assert.equal(calculateOverallScore(makeScores(10, 0, 0, 0)), 3);
  assert.equal(calculateOverallScore(makeScores(0, 10, 0, 0)), 3);
  assert.equal(calculateOverallScore(makeScores(0, 0, 10, 0)), 2.5);
  assert.equal(calculateOverallScore(makeScores(0, 0, 0, 10)), 1.5);
});

test('calculateOverallScore rejects missing or non-numeric dimension scores', () => {
  assert.throws(
    () => calculateOverallScore({ clarity: { score: 7 } }),
    { code: 'INVALID_SCORE', statusCode: 502 }
  );
  assert.throws(
    () => calculateOverallScore(makeScores(7, NaN, 6, 5)),
    { code: 'INVALID_SCORE', statusCode: 502 }
  );
  assert.throws(
    () => calculateOverallScore(makeScores(7, '8', 6, 5)),
    { code: 'INVALID_SCORE', statusCode: 502 }
  );
});
