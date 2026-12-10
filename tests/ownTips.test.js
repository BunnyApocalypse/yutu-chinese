// Tests for src/ownTips.js: the learner's own way to remember a character
// or a word, and that nothing is kept while they keep the default.
//
// Run with: npm test

import test from 'node:test';
import assert from 'node:assert/strict';

import { cleanTip, ownTipsFrom, withOwnTip, ownTipKey, OWN_TIP_MAX } from '../src/ownTips.js';

const AI_TIP = 'A child 子 under a roof 宀 learning.';

test('the text is kept tidied: spaces and line breaks as one space, none at the ends', () => {
  assert.equal(cleanTip('  A roof\n\nover   a child  '), 'A roof over a child');
});

test('nothing of the learner own is nothing to keep: empty, or the offered tip unchanged', () => {
  assert.equal(cleanTip(''), '');
  assert.equal(cleanTip('   \n '), '');
  assert.equal(cleanTip(AI_TIP, AI_TIP), '');
  // Unchanged but for spaces counts as unchanged.
  assert.equal(cleanTip(` ${AI_TIP.replace(' ', '\n')} `, AI_TIP), '');
  // Changed in the least is the learner's own.
  assert.equal(cleanTip(AI_TIP + '!', AI_TIP), AI_TIP + '!');
});

test('a tip is at most OWN_TIP_MAX letters, counted as characters, not code units', () => {
  const long = '學'.repeat(OWN_TIP_MAX + 20);
  assert.equal(Array.from(cleanTip(long)).length, OWN_TIP_MAX);
  // A character outside the basic plane (𠂉) is not cut in half.
  const astral = '𠂉'.repeat(OWN_TIP_MAX + 1);
  assert.equal(cleanTip(astral), '𠂉'.repeat(OWN_TIP_MAX));
});

test("the characters' tips are found among the setting records, cleared ones left out", () => {
  const tips = ownTipsFrom([
    { key: 'script', value: 'traditional' },
    { key: ownTipKey('學'), value: 'Mine for 學' },
    { key: ownTipKey('学'), value: 'Mine for 学' },
    { key: ownTipKey('大'), value: '' },
  ]);
  assert.deepEqual([...tips], [
    ['學', 'Mine for 學'],
    ['学', 'Mine for 学'],
  ]);
});

test("a word's own tip: set, changed, taken away, and nothing to save when nothing changes", () => {
  const word = { id: '東西|dong1xi5', traditional: '東西', simplified: '东西', pinyin: 'dong1xi5', changedAt: 5 };
  assert.equal(withOwnTip(word, ''), null, 'no field for an empty box');
  assert.equal(withOwnTip(word, AI_TIP, AI_TIP), null, 'no field for the AI tip copied in');
  const withTip = withOwnTip(word, ' East and west: things ');
  assert.equal(withTip.ownTip, 'East and west: things');
  assert.equal(withOwnTip(withTip, 'East and west: things'), null, 'the same again');
  assert.equal(withOwnTip(withTip, 'East, west').ownTip, 'East, west');
  const cleared = withOwnTip(withTip, '');
  assert.ok(!('ownTip' in cleared), 'the field goes, rather than kept empty');
  assert.equal(cleared.id, word.id);
  // Set back to the AI tip unchanged: the learner's own is gone.
  assert.ok(!('ownTip' in withOwnTip(withTip, AI_TIP, AI_TIP)));
});
