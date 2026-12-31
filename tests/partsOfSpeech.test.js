// Tests for src/partsOfSpeech.js: finding a word's parts of speech in the
// file, and the file itself.
//
//     npm test

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { KINDS, partsOfSpeechIn } from '../src/partsOfSpeech.js';
import en from '../src/text/en.js';

const file = fs.readFileSync('data/parts-of-speech/parts-of-speech.tsv', 'utf8');

test('a word is found by its characters and its reading', () => {
  assert.deepEqual(partsOfSpeechIn(file, '影響|ying3xiang3'), ['verb', 'noun']);
  // 好 hǎo and hào are two words.
  assert.equal(partsOfSpeechIn(file, '好|hao3')[0], 'adjective');
  assert.deepEqual(partsOfSpeechIn(file, '好|hao4'), ['verb']);
  // A verb in the HSK list, a noun too by its measure word (一個支持); 打架 has
  // one as well (一場架), but no source calls it a noun.
  assert.deepEqual(partsOfSpeechIn(file, '支持|zhi1chi2'), ['verb', 'noun']);
  assert.deepEqual(partsOfSpeechIn(file, '打架|da3jia4'), ['verb']);
  // Put right by hand in scripts/build-parts-of-speech.js.
  assert.deepEqual(partsOfSpeechIn(file, '為什麼|wei4shen2me5'), ['adverb']);
});

test('no label for what the file does not have', () => {
  assert.deepEqual(partsOfSpeechIn(file, '影響|ying3'), []);
  assert.deepEqual(partsOfSpeechIn(file, '我們是同學。|sentence'), []);
  assert.deepEqual(partsOfSpeechIn(file, '水|radical'), []);
  assert.deepEqual(partsOfSpeechIn(file, '影響|'), []);
});

test('every line has one to three known parts of speech, and each word one line', () => {
  const lines = file.split('\n').filter((line) => line !== '' && !line.startsWith('#')).map((line) => line.split('\t'));
  assert.ok(lines.length > 50000);
  assert.deepEqual(lines.filter(([, , letters]) => !/^.{1,3}$/.test(letters) || [...letters].some((letter) => !KINDS[letter])), []);
  assert.equal(new Set(lines.map(([traditional, pinyin]) => `${traditional}|${pinyin}`)).size, lines.length);
});

test('every part of speech has its text', () => {
  assert.deepEqual(Object.values(KINDS).filter((kind) => !en[`pos.${kind}`]), []);
});
