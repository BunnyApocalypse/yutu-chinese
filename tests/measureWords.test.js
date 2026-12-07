// Tests for src/measureWords.js: reading the measure words and finding a
// word's.
//
// Run with: npm test

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { readMeasureWords, measureWordsOf } from '../src/measureWords.js';

test('measure words are read by word ID, both forms and the reading kept', () => {
  const table = readMeasureWords(
    '# CC-CEDICT 2026-12-06; Wiktionary via kaikki.org 2026-10-30\n' +
      '書\tshu1\t本[ben3],部[bu4],冊|册[ce4]\tcw\n' +
      '車\tche1\t輛|辆[liang4],乘[]\tcw\n',
  );
  assert.deepEqual(measureWordsOf(table, { id: '書|shu1' }), [
    { traditional: '本', simplified: '本', pinyin: 'ben3' },
    { traditional: '部', simplified: '部', pinyin: 'bu4' },
    { traditional: '冊', simplified: '册', pinyin: 'ce4' },
  ]);
  // A reading the sources don't give is empty.
  assert.deepEqual(measureWordsOf(table, { id: '車|che1' })[1], { traditional: '乘', simplified: '乘', pinyin: '' });
  // Another reading of the same characters, or a word not there: none.
  assert.deepEqual(measureWordsOf(table, { id: '書|Shu1' }), []);
  assert.deepEqual(measureWordsOf(table, { id: '你|ni3' }), []);
});

test("the real file reads, and its words' readings are the dictionary's", () => {
  const table = readMeasureWords(fs.readFileSync('data/measure-words/measure-words.tsv', 'utf8'));
  assert.ok(table.size > 2000);
  // 東西 "thing" has them, 東西 "east and west" not (scripts/build-measure-words.js).
  assert.ok(measureWordsOf(table, { id: '東西|dong1xi5' }).some((word) => word.traditional === '件'));
  assert.deepEqual(measureWordsOf(table, { id: '東西|dong1xi1' }), []);
  const ids = new Set(
    fs
      .readFileSync('data/cedict/dictionary.tsv', 'utf8')
      .split('\n')
      .filter((line) => line !== '' && !line.startsWith('#'))
      .map((line) => line.split('\t'))
      .map(([traditional, , pinyin]) => `${traditional}|${pinyin}`),
  );
  const strays = [...table.keys()].filter((id) => !ids.has(id));
  assert.deepEqual(strays, []);
});
