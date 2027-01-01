import assert from 'node:assert/strict';
import test from 'node:test';
import { findMissingDetails } from './detailCheck.js';

test('equivalent number formats and quote styles count as kept', () => {
  assert.deepEqual(findMissingDetails('budget 12000, 15 din, 10:30', 'Budget: Rs 12,000 over 15 days at 10:30'), []);
  assert.deepEqual(findMissingDetails('budget 12k', 'Budget 12,000'), []);
  assert.deepEqual(findMissingDetails('१५ दिन', '15 days'), []);
  assert.deepEqual(findMissingDetails('call it “Night Owl”', 'Name: "Night Owl"'), []);
});

test('single digits may be spelled out', () => {
  assert.deepEqual(findMissingDetails('2 days leave', 'two days of leave'), []);
});

test('dropped numbers, links, emails and quoted text are reported once', () => {
  assert.deepEqual(
    findMissingDetails('Use https://a.dev/x?id=99. Mail me@b.co about "Night Owl", 250 words, 250 max, 9.75%', 'Write it'),
    ['https://a.dev/x?id=99', 'me@b.co', 'night owl', '250', '9.75']
  );
});

test('a longer number does not hide a dropped one', () => {
  assert.deepEqual(findMissingDetails('12 slides', '120 slides'), ['12']);
});
