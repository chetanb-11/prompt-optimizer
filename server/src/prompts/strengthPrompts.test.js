import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_STRENGTH, QUESTIONS_PROMPT, REVIEW_INSTRUCTION, STRENGTHS, buildSystemPrompt } from './strengthPrompts.js';

test('every mode has a default and three different strengths that keep the basic rules', () => {
  assert.deepEqual(DEFAULT_STRENGTH, {
    clarity: 'strong', concise: 'light', reasoning: 'strong', system_prompt: 'strong', tone: 'light',
  });
  for (const mode of Object.keys(DEFAULT_STRENGTH)) {
    const modeKey = mode === 'tone' ? 'tone_formal' : mode;
    const prompts = STRENGTHS.map(strength => buildSystemPrompt({ mode, modeKey, strength, preset: 'claude' }));
    assert.equal(new Set(prompts).size, 3, mode);
    for (const prompt of prompts) {
      assert.match(prompt, /must stand alone/i, mode);
      assert.match(prompt, /never invent facts/i, mode);
      assert.match(prompt, /FOR Claude/, mode);
      assert.doesNotMatch(prompt, /undefined/, mode);
    }
  }
});

test('clarity keeps short tasks short at every strength', () => {
  for (const strength of ['strong', 'max']) {
    assert.match(buildSystemPrompt({ mode: 'clarity', modeKey: 'clarity', strength }), /a short message stays short/i);
  }
  assert.doesNotMatch(buildSystemPrompt({ mode: 'clarity', modeKey: 'clarity', strength: 'light' }), /EXPERT PLAYBOOKS/);
});

test('the review has a fixed checklist and questions are optional and private', () => {
  for (const item of ['Lost details', 'Contradictions', 'Invented facts', 'Gaps', 'Filler', 'Size and language']) {
    assert.ok(REVIEW_INSTRUCTION.includes(item + ':'), item);
  }
  assert.match(QUESTIONS_PROMPT, /return an empty list/i);
  assert.match(QUESTIONS_PROMPT, /could be pasted under a different prompt, rewrite it or drop it/i);
  assert.match(QUESTIONS_PROMPT, /never ask vague, generic questions/i);
  assert.match(QUESTIONS_PROMPT, /never ask for passwords/i);
});
