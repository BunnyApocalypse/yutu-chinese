// Tests for src/wordTips.js: reading the word tips and putting the
// characters in.
//
// Run with: npm test

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { parseWordTips, fillWordTip, charSense } from '../src/wordTips.js';
import { readDictionary, lookUp } from '../src/dictionary.js';
import { parseCharacters } from '../src/characters.js';

test('word tips are read by word ID, the characters put in for either script', () => {
  const tips = parseWordTips('# a comment\n\n東西\tdong1xi5\tEverything came from {1} east or {2} west: things.\nbad line\n');
  assert.equal(tips.size, 1);
  const tip = tips.get('東西|dong1xi5');
  assert.equal(fillWordTip(tip, ['東', '西']), 'Everything came from 東 east or 西 west: things.');
  assert.equal(fillWordTip(tip, ['东', '西']), 'Everything came from 东 east or 西 west: things.');
  // A character the word doesn't have (written otherwise since): no tip.
  assert.equal(fillWordTip('{1} and {3}', ['東', '西']), null);
});

test("a character's sense in a word's link: Make Me a Hanzi's order, CC-CEDICT's reading", () => {
  const dictionary = readDictionary(fs.readFileSync(new URL('../data/cedict/dictionary.tsv', import.meta.url), 'utf8'));
  const characters = parseCharacters(fs.readFileSync(new URL('../data/makemeahanzi/dictionary.txt', import.meta.url), 'utf8'));
  const sense = (char, syllable) => charSense(lookUp(dictionary, char), syllable, characters.get(char)?.definition || '');
  // The core meaning first, as Make Me a Hanzi has it (CC-CEDICT starts
  // 尊 with "senior").
  assert.equal(sense('尊', 'zun1'), 'to honor');
  // Only a sense of this reading: 假 jià is a vacation, not "fake".
  assert.equal(sense('假', 'jia4'), 'vacation');
  assert.equal(sense('假', 'jia3'), 'fake');
  // None Make Me a Hanzi gives is CC-CEDICT's for this reading: its first.
  assert.equal(sense('離', 'li2'), 'to leave');
  assert.equal(sense('題', 'ti2'), 'topic');
  // A neutral tone in the word: the character's own reading's senses.
  assert.equal(sense('息', 'xi5'), 'to cease'); // the senses of 息 xī
  // ü written as v in the app's readings.
  assert.equal(sense('律', 'lv4'), 'law');
  // Nothing known: Make Me a Hanzi's first, or null.
  assert.equal(charSense([], 'xx1', 'one; single'), 'one');
  assert.equal(charSense([], null, ''), null);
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
