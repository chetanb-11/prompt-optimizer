import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CHAIN_STEP_PROMPT, COMPARISON_PROMPT, COMPARE_SCHEMA, MODE_PROMPTS,
  OPTIMIZE_SCHEMA, PRESET_INSTRUCTIONS,
} from './systemPrompts.js';

const { chatgpt, claude, gemini } = PRESET_INSTRUCTIONS;

test('model presets put long context before the question and avoid fabricated examples', () => {
  for (const preset of [chatgpt, claude, gemini]) {
    assert.match(preset, /long context before the question/i);
    assert.match(preset, /user's own examples or clearly marked placeholders/i);
    assert.match(preset, /never invent facts/i);
  }
  assert.match(gemini, /key constraints at the start/i);
});

test('example policies differ by target model', () => {
  assert.match(chatgpt, /examples only when the output format is complex/i);
  assert.match(claude, /a few relevant examples.*<example>.*<\/example>/i);
  assert.match(gemini, /include examples by default/i);
});

test('reasoning and comparison prompts specify outcomes and verification', () => {
  const strategy = COMPARISON_PROMPT.split('\n').find(line => line.startsWith('3.'));
  for (const prompt of [MODE_PROMPTS.reasoning, strategy]) {
    assert.match(prompt, /clear goal/i);
    assert.match(prompt, /success criteria/i);
    assert.match(prompt, /final check/i);
  }
  for (const prompt of [chatgpt, claude, gemini, MODE_PROMPTS.reasoning, COMPARISON_PROMPT]) {
    assert.doesNotMatch(prompt, /step[ -]by[ -]step|<\/?thinking>|show your reasoning|chain[ -]of[ -]thought/i);
  }
});

test('modes and variants keep the rewritten prompt separate from the explanation', () => {
  for (const schema of [OPTIMIZE_SCHEMA, COMPARE_SCHEMA.properties.variants.items]) {
    for (const field of ['optimized', 'explanation']) {
      assert.ok(schema.required.includes(field));
      assert.equal(schema.properties[field].type, 'string');
    }
    assert.match(schema.properties.optimized.description, /only the rewritten prompt/i);
    assert.match(schema.properties.explanation.description, /main changes and why/i);
  }
  for (const prompt of [...Object.values(MODE_PROMPTS), COMPARISON_PROMPT]) {
    assert.doesNotMatch(prompt, /no explanation|output only the improved prompt/i);
    assert.match(prompt, /"optimized"/);
    assert.match(prompt, /only the rewritten prompt/i);
    assert.match(prompt, /"explanation".*main changes and why/i);
  }
  assert.match(CHAIN_STEP_PROMPT, /"result".*"explanation".*"final"/);
});

test('every mode, comparison variant and chain result requires a complete standalone rewrite', () => {
  for (const [name, prompt] of Object.entries({
    ...MODE_PROMPTS, variants: COMPARISON_PROMPT, chain: CHAIN_STEP_PROMPT,
  })) {
    assert.match(prompt, /must stand alone/i, name);
    assert.match(prompt, /every requirement, listed item, number and name/i, name);
    assert.match(prompt, /never refer to "the original request" or "the provided list"/i, name);
    assert.match(prompt, /complete lists/i, name);
  }
  assert.match(COMPARISON_PROMPT, /independently to every variant/i);
  assert.match(CHAIN_STEP_PROMPT, /every step result and the final prompt/i);
});

test('concise instructions shorten wording without relaxing requirements', () => {
  assert.match(MODE_PROMPTS.concise, /shorten wording/i);
  assert.match(MODE_PROMPTS.concise, /never drop a requirement/i);
  assert.match(COMPARISON_PROMPT, /Minimal & Direct: .*retaining every requirement/i);
  assert.match(PRESET_INSTRUCTIONS.api_efficient, /preserving every requirement/i);
});

test('clarity upgrades the prompt with expert additions without overriding the user', () => {
  const { clarity, ...others } = MODE_PROMPTS;
  for (const part of [/expert role/i, /valuable additions/i, /edge cases/i, /output format/i, /quality bar/i]) {
    assert.match(clarity, part);
  }
  assert.match(clarity, /user's own requirements always win/i);
  assert.match(clarity, /never invent personal facts about the user/i);
  assert.match(clarity, /do not carry out the task/i);
  assert.match(clarity, /match the size to the task/i);
  assert.match(clarity, /user's language/i);
  for (const playbook of ['App, website', 'Code, debugging', 'Learning', 'Writing, email', 'Image, video', 'Research', 'Career', 'Business', 'Planning']) {
    assert.ok(clarity.includes(`\n- ${playbook}`), playbook);
  }
  for (const [name, prompt] of Object.entries(others)) {
    assert.doesNotMatch(prompt, /valuable additions/i, name);
  }
});
