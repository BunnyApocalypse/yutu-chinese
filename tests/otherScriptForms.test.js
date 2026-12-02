// Tests for src/otherScriptForms.js: the learner's forms in the other script
// held in one place, worked out from the words and cards held in memory
// (studyData.js, on a store in memory), with the change table built from
// Make Me a Hanzi's real dictionary, as formsLoader.js builds it.
//
// Run with: npm test

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { parseCharacters } from '../src/characters.js';
import { createChangeTable, keyOf } from '../src/scriptKeys.js';
import { createStudyData } from '../src/studyData.js';
import { createOtherScriptForms } from '../src/otherScriptForms.js';

const characters = parseCharacters(fs.readFileSync('data/makemeahanzi/dictionary.txt', 'utf8'));

const word = (traditional, simplified, more = {}) => ({
  id: `${traditional}|x`,
  traditional,
  simplified,
  definition: 'a word',
  order: 0,
  ...more,
});

// 問題 was reviewed first (a card from before Learn), then 安靜 and 我們 were
// learned in Learn; 乾淨 isn't learned. 人 is written alike.
const WENTI = word('問題', '问题');
const ANJING = word('安靜', '安静', { learnedAt: 200 });
const WOMEN = word('我們', '我们', { learnedAt: 300 });
const GANJING = word('乾淨', '干净');
const REN = word('人', '人', { learnedAt: 50 });
const SENTENCE = word('我們好', '我们好', { id: '我們好|sentence', kind: 'sentence', learnedAt: 10 });
const RADICAL = word('門', '门', { id: '門|radical', kind: 'radical', learnedAt: 20 });
const WORDS = [WENTI, ANJING, WOMEN, GANJING, REN, SENTENCE, RADICAL];
const CARDS = [{ id: `${WENTI.id}#writing`, wordId: WENTI.id, firstReviewedAt: 100 }];

// Pairs of the ready-made lists, for "also in".
const MORE_PAIRS = [['間', '间'], ['開', '开']];

// The forms over the words and cards above. `settings` may be changed by
// the test; `loads` counts the loadings.
async function setUp(settings = {}) {
  const store = {
    words: WORDS,
    cards: CARDS,
    async readAll() {
      return { words: store.words, cards: store.cards, decks: [] };
    },
    async readWord() {
      return { word: undefined, cards: [] };
    },
  };
  const data = createStudyData({ store });
  await data.reload();
  const current = { otherScript: 'different', script: 'traditional', bothScripts: false, ...settings };
  const counter = { loads: 0, fail: false };
  const forms = createOtherScriptForms({
    data,
    getSettings: () => current,
    load: async () => {
      counter.loads += 1;
      if (counter.fail) {
        throw new Error('not fetched');
      }
      return { table: createChangeTable(characters), morePairs: MORE_PAIRS };
    },
  });
  return { forms, data, store, settings: current, counter };
}

const traditionalOf = (items) => items.map((item) => item.word.traditional);

test('nothing waits before the forms are loaded, or with the setting off', async () => {
  const { forms, settings } = await setUp();
  assert.deepEqual(forms.waiting(), []);
  assert.equal(forms.loaded(), false);
  await forms.load();
  assert.equal(forms.loaded(), true);
  assert.ok(forms.waiting().length > 0);
  settings.otherScript = 'off';
  assert.deepEqual(forms.waiting(), []);
});

test('the words wait in the order learned, a first review counting as learning', async () => {
  const { forms } = await setUp();
  await forms.load();
  // 問題 (first reviewed at 100) teaches 門 → 门 before 我們 (learned at
  // 300), which then has nothing left to teach; 乾淨 isn't learned; 人 is
  // written alike; the sentence and the radical are left out.
  assert.deepEqual(traditionalOf(forms.waiting()), ['問題', '安靜']);
  assert.ok(forms.waiting()[0].keys.map(keyOf).includes('門→门'));
});

test('"All written differently" waits for every learned word that differs', async () => {
  const { forms } = await setUp({ otherScript: 'all' });
  await forms.load();
  assert.deepEqual(traditionalOf(forms.waiting()), ['問題', '安靜', '我們']);
});

test('what waits is worked out again only after the words change', async () => {
  const { forms, data, store } = await setUp();
  await forms.load();
  const first = forms.waiting();
  assert.equal(forms.waiting(), first);
  // 乾淨 learned now.
  store.words =WORDS.map((each) => (each === GANJING ? { ...GANJING, learnedAt: 400 } : each));
  await data.reload();
  assert.notEqual(forms.waiting(), first);
  assert.deepEqual(traditionalOf(forms.waiting()), ['問題', '安靜', '乾淨']);
});

test('a word whose forms were learned waits no more', async () => {
  const { forms, data } = await setUp();
  await forms.load();
  data.keep({ words: [{ ...WENTI, formsLearnedAt: 500 }] });
  await data.settled();
  // 問題's 門 → 门 is known now, so 我們 still has nothing to teach.
  assert.deepEqual(traditionalOf(forms.waiting()), ['安靜']);
});

test('where else a change is: the other words with it, then characters from the lists', async () => {
  const { forms } = await setUp();
  await forms.load();
  const door = forms.changesToShow(WENTI).find((change) => keyOf(change) === '門→门');
  const found = forms.elsewhere(door, WENTI);
  assert.deepEqual(traditionalOf(found.words.map((each) => ({ word: each }))), ['我們']);
  assert.deepEqual(found.characters, [['間', '间']]);
});

test("the word's page: its forms for someone using both scripts", async () => {
  const { forms, counter } = await setUp({ otherScript: 'off', bothScripts: true });
  const shown = await forms.forPage(WOMEN);
  assert.equal(shown.script, 'simplified');
  assert.deepEqual(shown.changes.map(keyOf), ['門→门']);
  // A word not learned has its forms on its page too.
  assert.ok((await forms.forPage(GANJING)).changes.length > 0);
  // Loaded once; with the setting off, nothing waits in Learn.
  assert.equal(counter.loads, 1);
  assert.deepEqual(forms.waiting(), []);
});

test("the word's page: nothing for one script, a word written alike, a sentence or a radical", async () => {
  const one = await setUp({ otherScript: 'off', bothScripts: false });
  assert.equal(await one.forms.forPage(WOMEN), null);
  assert.equal(one.counter.loads, 0);
  const { forms } = await setUp();
  assert.equal(await forms.forPage(REN), null);
  assert.equal(await forms.forPage(SENTENCE), null);
  assert.equal(await forms.forPage(RADICAL), null);
});

test('the other script is the one the cards are not in', async () => {
  const { forms, settings } = await setUp();
  assert.deepEqual(forms.viewOf(WOMEN), { own: 'traditional', other: 'simplified' });
  settings.script = 'simplified';
  assert.deepEqual(forms.viewOf(WOMEN), { own: 'simplified', other: 'traditional' });
});

test('a load that failed is tried again', async () => {
  const { forms, counter } = await setUp();
  counter.fail = true;
  await assert.rejects(forms.load());
  counter.fail = false;
  await forms.load();
  assert.equal(counter.loads, 2);
  assert.equal(forms.loaded(), true);
});
