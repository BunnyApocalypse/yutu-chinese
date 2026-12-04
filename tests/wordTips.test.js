// Tests for src/wordTips.js: reading the word tips and putting the
// characters in.
//
// Run with: npm test

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { parseWordTips, fillWordTip } from '../src/wordTips.js';

test('word tips are read by word ID, the characters put in for either script', () => {
  const tips = parseWordTips('# a comment\n\n東西\tdong1xi5\tEverything came from {1} east or {2} west: things.\nbad line\n');
  assert.equal(tips.size, 1);
  const tip = tips.get('東西|dong1xi5');
  assert.equal(fillWordTip(tip, ['東', '西']), 'Everything came from 東 east or 西 west: things.');
  assert.equal(fillWordTip(tip, ['东', '西']), 'Everything came from 东 east or 西 west: things.');
  // A character the word doesn't have (written otherwise since): no tip.
  assert.equal(fillWordTip('{1} and {3}', ['東', '西']), null);
});

test("the app's word tips name only their own word's characters", () => {
  const text = fs.readFileSync(new URL('../data/word-tips/tips.tsv', import.meta.url), 'utf8');
  const tips = parseWordTips(text);
  assert.ok(tips.size > 0);
  for (const [id, tip] of tips) {
    const chars = Array.from(id.split('|')[0]);
    assert.notEqual(fillWordTip(tip, chars), null, id);
    for (let number = 1; number <= chars.length; number++) {
      assert.ok(tip.includes(`{${number}}`), `${id}: {${number}} missing`);
    }
    assert.doesNotMatch(tip, /[㐀-鿿]/, `${id}: Chinese written in`);
  }
});
