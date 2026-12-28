// Tests for the words a character is used in (src/wordsWithCharacter.js), on
// made-up lists and on the real ones in data/wordlists/.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { wordsWithCharacter } from '../src/wordsWithCharacter.js';
import { parseReadyList } from '../src/words.js';

const entry = (level, simplified, traditional, pinyin) => ({ level, simplified, traditional, pinyin, meaning: '', group: '' });
const word = (traditional, simplified, pinyin, extra = {}) => ({ id: `${traditional}|${pinyin}`, traditional, simplified, pinyin, definition: '', ...extra });

const LISTS = {
  'hsk-2025': [
    entry('1', '学生', '學生', 'xue2sheng5'),
    entry('1', '医生', '醫生', 'yi1sheng1'),
    entry('2', '生日', '生日', 'sheng1ri4'),
    entry('3', '先生', '先生', 'xian1sheng5'),
  ],
  tocfl: [
    entry('Novice 1', '学生', '學生', 'xue2sheng1'),
    entry('Novice 2', '生日', '生日', 'sheng1ri4'),
    entry('1', '男生', '男生', 'nan2sheng1'),
    entry('3', '生', '生', 'sheng1'),
  ],
};

test("the learner's words come first, then the lists' words without them", () => {
  const own = [word('醫生', '医生', 'yi1sheng1')];
  const found = wordsWithCharacter('生', { own, lists: LISTS, script: 'simplified' });
  assert.deepEqual(found.own.map((w) => w.traditional), ['醫生']);
  assert.deepEqual(found.listed.map((e) => e.traditional), ['學生', '生日', '先生', '男生']);
});

test("traditional takes TOCFL's order first, simplified HSK's", () => {
  const traditional = wordsWithCharacter('生', { own: [], lists: LISTS, script: 'traditional' });
  assert.deepEqual(traditional.listed.map((e) => e.traditional), ['學生', '生日', '男生', '醫生', '先生']);
  // The word is listed once, as the first list has it (TOCFL reads 學生 xuéshēng).
  assert.equal(traditional.listed[0].pinyin, 'xue2sheng1');
  const simplified = wordsWithCharacter('生', { own: [], lists: LISTS, script: 'simplified' });
  assert.equal(simplified.listed[0].pinyin, 'xue2sheng5');
});

test("the page's own word and the character itself are left out", () => {
  const found = wordsWithCharacter('生', { own: [word('生', '生', 'sheng1')], lists: LISTS, script: 'traditional', except: ['先生', '先生'] });
  assert.deepEqual(found.own, []);
  assert.ok(!found.listed.some((e) => e.traditional === '先生' || e.traditional === '生'));
});

test('a character is found by either form, and a word of yours by its characters, whatever its reading', () => {
  // 学 is only in the simplified forms; 學生 is yours with another reading.
  const found = wordsWithCharacter('学', { own: [word('學生', '学生', 'xue2sheng1')], lists: LISTS, script: 'simplified' });
  assert.deepEqual(found.own.map((w) => w.traditional), ['學生']);
  assert.deepEqual(found.listed, []);
});

test('sentences and radicals of yours are not words with the character', () => {
  const own = [
    word('我是學生。', '我是学生。', '', { kind: 'sentence' }),
    word('生', '生', '', { kind: 'radical' }),
    word('生活', '生活', 'sheng1huo2'),
    word('生', '生', 'sheng1'),
  ];
  const found = wordsWithCharacter('活', { own, lists: { 'hsk-2025': [], tocfl: [] }, script: 'traditional' });
  assert.deepEqual(found.own.map((w) => w.traditional), ['生活']);
});

test('shorter words of yours come first', () => {
  const own = [word('大學生', '大学生', 'da4xue2sheng1'), word('學生', '学生', 'xue2sheng5'), word('留學生', '留学生', 'liu2xue2sheng1')];
  const found = wordsWithCharacter('生', { own, lists: { 'hsk-2025': [], tocfl: [] }, script: 'traditional' });
  assert.deepEqual(found.own.map((w) => w.traditional), ['學生', '大學生', '留學生']);
});

test('the real lists: 先 in traditional starts with TOCFL, 祖先 still before 首先 there', () => {
  const lists = {
    'hsk-2025': parseReadyList(fs.readFileSync('data/wordlists/hsk/hsk-2025.tsv', 'utf8')),
    tocfl: parseReadyList(fs.readFileSync('data/wordlists/tocfl/tocfl.tsv', 'utf8')),
  };
  const traditional = wordsWithCharacter('先', { own: [], lists, script: 'traditional', except: ['先生'] }).listed.map((e) => e.traditional);
  // Within TOCFL, level 3 (祖先) is easier than level 4 (首先).
  assert.ok(traditional.indexOf('祖先') < traditional.indexOf('首先'));
  // In simplified, HSK's order: 首先 is HSK 4, 祖先 HSK 6.
  const simplified = wordsWithCharacter('先', { own: [], lists, script: 'simplified', except: ['先生'] }).listed.map((e) => e.simplified);
  assert.ok(simplified.indexOf('首先') < simplified.indexOf('祖先'));
  // 生 has dozens, each once.
  const sheng = wordsWithCharacter('生', { own: [], lists, script: 'traditional' }).listed;
  assert.ok(sheng.length > 50);
  assert.equal(new Set(sheng.map((e) => e.traditional)).size, sheng.length);
});
