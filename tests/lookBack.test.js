// Tests for src/lookBack.js: what a verdict changed on a card looked back at
// makes of its review.
//
// Run with: npm test

import test from 'node:test';
import assert from 'node:assert/strict';

import { turnedVerdict } from '../src/lookBack.js';
import { AGAIN, HARD, GOOD } from '../src/scheduler.js';

test('A missed character said to be right makes the word right, and back', () => {
  const review = { passedPerChar: [true, false], suggestedPerChar: [true, false], hintPerChar: [false, false] };
  const right = turnedVerdict({ type: 'writing', review }, 1);
  // (Judged missed and overruled: Hard at best, suggestGrade.)
  assert.deepEqual(right, { grade: HARD, passedPerChar: [true, true], extra: {} });
  // The review itself is left as it was, to be saved by the caller.
  assert.deepEqual(review.passedPerChar, [true, false]);
  assert.equal(turnedVerdict({ type: 'writing', review }, 0).grade, AGAIN);
});

test('A hint still counts, and a review without those details will do', () => {
  const hinted = { passedPerChar: [false], suggestedPerChar: [true], hintPerChar: [true] };
  assert.equal(turnedVerdict({ type: 'writing', review: hinted }, 0).grade, HARD);
  assert.equal(turnedVerdict({ type: 'writing', review: { passedPerChar: [false] } }, 0).grade, GOOD);
});

test("A tone's verdict turned is no longer a variant accepted, the others stay", () => {
  const review = { passedPerChar: [true, true], variantPerChar: [true, true] };
  assert.deepEqual(turnedVerdict({ type: 'tone', review }, 0), {
    grade: AGAIN,
    passedPerChar: [false, true],
    extra: { variantPerChar: [false, true] },
  });
});
