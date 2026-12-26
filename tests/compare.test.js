// The plain-calculation side of the comparison with stable (`npm run
// compare`, tests/browser/compare/): what counts as a difference, and that a
// walk is the same every time.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { differences, kindOf } from './browser/compare/differences.js';
import { KINDS, kindOfWalk, nextAction, randomFrom, startingRecords } from './browser/compare/walk.js';

const seen = (more = {}) => ({ screen: 'Review, done-panel', lines: [], controls: [], saved: {}, ...more });

test('the same in both is no difference, whatever the order', () => {
  assert.deepEqual(differences(seen({ lines: ['a', 'b'] }), seen({ lines: ['b', 'a'] })), []);
});

test('text and controls in one version only are told, each as often as it is there', () => {
  assert.deepEqual(differences(seen({ lines: ['a', 'a'], controls: ['next'] }), seen({ lines: ['a', 'c'], controls: ['next (off)'] })), [
    'text only in stable: a',
    'text only in test: c',
    'control only in stable: next',
    'control only in test: next (off)',
  ]);
});

test('on another screen only that is told, and what is saved', () => {
  const found = differences(seen({ lines: ['a'], saved: { settings: { font: '{"value":1}' } } }), seen({ screen: 'Learn', lines: ['b'], saved: { settings: { font: '{"value":2}' } } }));
  assert.deepEqual(found, [
    'another screen: "Review, done-panel" in stable, "Learn" in test',
    'saved differently: settings font, value: 1 in stable, 2 in test',
  ]);
});

test('a record saved in one version only is told', () => {
  assert.deepEqual(differences(seen({ saved: { reviews: { r1: '{}' } } }), seen({ saved: { reviews: {} } })), ['saved only in stable: reviews r1']);
});

test('the same difference with another word or number is of the same kind', () => {
  assert.equal(kindOf('text only in test: 大 · 3 cards'), kindOf('text only in test: 你好 · 12 cards'));
  assert.notEqual(kindOf('text only in test: Next'), kindOf('text only in stable: Next'));
});

test('a walk starts the same every time, and differs from the next', () => {
  const records = (number) => JSON.stringify(startingRecords(number, randomFrom(number)));
  assert.equal(records(5), records(5));
  assert.notEqual(records(4), records(8));
  assert.deepEqual([0, 1, 2, 3].map(kindOfWalk), KINDS);
});

test('only what can be tapped in both versions is tapped, and nothing that leaves the app', () => {
  const tappable = ['grade "Good"', 'only-in-test', 'sync-now-button', 'feedback-button'].map((name) => ({ name, kind: 'button' }));
  const shared = new Set(['grade "Good"', 'sync-now-button', 'feedback-button']);
  const tapped = new Set();
  for (let number = 0; number < 200; number++) {
    const action = nextAction(number, randomFrom(number), { ...seen(), studying: ['study-area'], tappable, card: false, writing: false }, shared);
    if (action.do === 'tap') tapped.add(action.name);
  }
  assert.deepEqual([...tapped], ['grade "Good"']);
});
