// Tests for src/nextScreen.js: what Review and Learn show next.
//
// Run with: npm test

import test from 'node:test';
import assert from 'node:assert/strict';

import { nextInReview, nextInLearn, nextInForms, nextInRound } from '../src/nextScreen.js';

const review = ({ due = 0, fresh = 0, waitingCount = 0, ...rest } = {}) =>
  nextInReview({
    plan: { next: due + fresh > 0 ? {} : null, dueCount: due, newCardCount: fresh, waitingCount },
    sitting: null,
    askFirst: true,
    smallestLimit: 20,
    words: 100,
    studied: 50,
    ...rest,
  });

test('Review asks how many only with more cards than the smallest number offered', () => {
  assert.equal(review({ due: 15, fresh: 5 }), 'card');
  assert.equal(review({ due: 15, fresh: 6 }), 'ask');
  assert.equal(review({ due: 200, askFirst: false }), 'card');
  // Asked already.
  assert.equal(review({ due: 200, sitting: { limit: null, done: 0 } }), 'card');
});

test('Review stops at the number chosen, but not with all of them chosen', () => {
  assert.equal(review({ due: 30, sitting: { limit: 20, done: 19 } }), 'card');
  assert.equal(review({ due: 30, sitting: { limit: 20, done: 20 } }), 'limitReached');
  assert.equal(review({ due: 30, sitting: { limit: null, done: 500 } }), 'card');
  // The number reached with the last card: simply the end.
  assert.equal(review({ sitting: { limit: 20, done: 20 } }), 'allDone');
});

test('Review with nothing due says why', () => {
  assert.equal(review(), 'allDone');
  assert.equal(review({ waitingCount: 50 }), 'nothingYet');
  assert.equal(review({ waitingCount: 49 }), 'allDone');
  assert.equal(review({ studied: 0 }), 'deckEmpty');
  assert.equal(review({ words: 0, studied: 0 }), 'noWords');
});

test("Learn goes on to the end of the sitting, or of the words waiting", () => {
  const learn = (given) => nextInLearn({ size: 5, learned: 0, waiting: 10, words: 100, inDeck: false, ...given });
  assert.equal(learn(), 'word');
  assert.equal(learn({ learned: 4 }), 'word');
  assert.equal(learn({ learned: 5 }), 'summary');
  assert.equal(learn({ learned: 2, waiting: 0 }), 'summary');
  assert.equal(learn({ waiting: 0 }), 'noneWaiting');
  assert.equal(learn({ waiting: 0, inDeck: true }), 'noneInDeck');
  assert.equal(learn({ waiting: 0, words: 0 }), 'noWords');
  assert.equal(learn({ size: 0 }), 'goalReached');
});

test('learning forms, the same way', () => {
  assert.equal(nextInForms({ size: 5, learned: 0, waiting: 8 }), 'word');
  assert.equal(nextInForms({ size: 5, learned: 5, waiting: 3 }), 'summary');
  assert.equal(nextInForms({ size: 5, learned: 2, waiting: 0 }), 'summary');
  assert.equal(nextInForms({ size: 0, learned: 0, waiting: 0 }), 'noneWaiting');
});

test('practice ends at its number, or when the cards run out', () => {
  assert.equal(nextInRound({ count: 30, limit: 20, done: 19 }), 'card');
  assert.equal(nextInRound({ count: 30, limit: 20, done: 20 }), 'end');
  assert.equal(nextInRound({ count: 30, limit: 40, done: 30 }), 'end');
  assert.equal(nextInRound({ count: 0, limit: 0, done: 0 }), 'end');
});
