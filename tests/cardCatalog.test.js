// Tests for src/cardCatalog.js: which cards a word can have, for Review, the
// lesson and the Progress tab alike.
//
// Run with: npm test

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { createCardCatalog } from '../src/cardCatalog.js';
import { CARD_TYPES, cardIdFor } from '../src/session.js';

const toneTable = JSON.parse(fs.readFileSync('data/cedict/tones.json', 'utf8'));

// The settings the catalog reads, as settings.js has them; `more` changes some.
const settingsWith = (more = {}) => ({
  script: 'traditional',
  bothScripts: false,
  pronunciation: 'mainlandOnly',
  enabledTypes: [...CARD_TYPES],
  sentenceReading: true,
  sentenceWriting: 'word',
  otherScript: 'off',
  otherScriptTypes: ['meaning', 'pinyin'],
  ...more,
});

// A catalog over settings that a test can change in place, with the tone
// table loaded.
async function catalogFor(more = {}) {
  const settings = settingsWith(more);
  const catalog = createCardCatalog({ getSettings: () => settings, loadToneTable: async () => toneTable });
  await catalog.load();
  return { catalog, settings };
}

const STUDY = { id: '學習|xue2xi2', traditional: '學習', simplified: '学习', pinyin: 'xue2xi2' };
const YOU = { id: '你|ni3', traditional: '你', simplified: '你', pinyin: 'ni3' };
const SENTENCE = {
  id: '我學習。|sentence',
  kind: 'sentence',
  traditional: '我學習。',
  simplified: '我学习。',
  pinyin: 'Wǒ xuéxí.',
  cloze: '學習',
};
const RADICAL = { id: '氵|radical', kind: 'radical', traditional: '氵', simplified: '氵', pinyin: 'shui3' };
const kinds = (catalog, word) => CARD_TYPES.filter((type) => catalog.hasCardType(word, type));
const writes = (steps) => steps.includes('test');

test('Review asks the kinds switched on, and none that is suspended', async () => {
  const { catalog, settings } = await catalogFor();
  assert.deepEqual(kinds(catalog, STUDY), ['meaning', 'pinyin', 'tone', 'writing']);
  settings.enabledTypes = ['meaning', 'writing'];
  assert.deepEqual(kinds(catalog, STUDY), ['meaning', 'writing'], 'a setting changed counts at once');
  assert.deepEqual(kinds(catalog, { ...STUDY, suspended: ['writing'] }), ['meaning']);
});

test('a sentence has the kinds its own settings ask for; a radical meaning and writing', async () => {
  const { catalog, settings } = await catalogFor({ enabledTypes: ['pinyin'] });
  // The word settings don't count for a sentence.
  assert.deepEqual(kinds(catalog, SENTENCE), ['meaning', 'writing']);
  settings.sentenceReading = false;
  settings.sentenceWriting = 'off';
  assert.deepEqual(kinds(catalog, SENTENCE), []);
  settings.enabledTypes = [...CARD_TYPES];
  // A radical with a reading still has no pinyin or tone card.
  assert.deepEqual(kinds(catalog, RADICAL), ['meaning', 'writing']);
});

test('a tone card needs one syllable per character', async () => {
  const { catalog } = await catalogFor();
  assert.ok(catalog.toneAnswersOf(STUDY));
  const odd = { ...STUDY, id: '學習|xue2', pinyin: 'xue2' };
  assert.equal(catalog.toneAnswersOf(odd), null);
  assert.deepEqual(kinds(catalog, odd), ['meaning', 'pinyin', 'writing']);
});

test('whether a word can have a tone card is kept, and judged again when its reading changes', async () => {
  const { catalog } = await catalogFor();
  const word = { ...STUDY };
  assert.ok(catalog.hasCardType(word, 'tone'));
  // Changed in place: the kept answer is not used.
  word.pinyin = 'xue2';
  assert.equal(catalog.hasCardType(word, 'tone'), false);
  word.pinyin = 'xue2xi2';
  assert.ok(catalog.hasCardType(word, 'tone'));
});

test('with no tone table, tones are judged against the word list alone, and it is loaded again next time', async () => {
  let attempts = 0;
  const catalog = createCardCatalog({
    getSettings: () => settingsWith(),
    loadToneTable: async () => {
      attempts += 1;
      if (attempts === 1) {
        throw new Error('offline');
      }
      return toneTable;
    },
  });
  await catalog.load();
  assert.ok(catalog.toneAnswersOf(STUDY), 'a word that fits still has its tone card');
  await catalog.load();
  await catalog.load();
  assert.equal(attempts, 2, 'loaded once it worked, then kept');
});

test('no stroke data is noted per script', async () => {
  const { catalog, settings } = await catalogFor({ otherScript: 'all', otherScriptTypes: ['meaning', 'writing'] });
  const learned = { ...STUDY, formsLearnedAt: 1 };
  catalog.markUnwritable(learned, 'simplified');
  // Studied in traditional: its own writing card stays, the one in simplified
  // ("Also read") goes.
  assert.ok(catalog.hasCardType(learned, 'writing'));
  assert.deepEqual(catalog.otherCardsOf(learned), { script: 'simplified', types: ['meaning'] });
  // Studied in simplified: the other way round.
  settings.script = 'simplified';
  assert.equal(catalog.hasCardType(learned, 'writing'), false);
  assert.deepEqual(catalog.otherCardsOf(learned), { script: 'traditional', types: ['meaning', 'writing'] });
  // Another word is not touched.
  assert.ok(catalog.hasCardType({ ...YOU }, 'writing'));
});

test('cards in the other script: only with the setting on, for a word whose forms were learned and differ', async () => {
  const { catalog, settings } = await catalogFor({ otherScriptTypes: ['meaning', 'pinyin', 'tone'] });
  const learned = { ...STUDY, formsLearnedAt: 1 };
  assert.equal(catalog.otherCardsOf(learned), null, 'setting off');
  settings.otherScript = 'all';
  assert.deepEqual(catalog.otherCardsOf(learned), { script: 'simplified', types: ['meaning', 'pinyin', 'tone'] });
  assert.equal(catalog.otherCardsOf(STUDY), null, 'forms not learned');
  assert.equal(catalog.otherCardsOf({ ...YOU, formsLearnedAt: 1 }), null, 'written alike');
  assert.equal(catalog.otherCardsOf({ ...SENTENCE, formsLearnedAt: 1 }), null, 'a sentence');
  assert.deepEqual(catalog.otherCardsOf({ ...learned, suspended: ['pinyin'] }).types, ['meaning', 'tone']);
  assert.deepEqual(catalog.otherCardsOf({ ...learned, id: '學習|xue2', pinyin: 'xue2' }).types, ['meaning', 'pinyin']);
});

test("a word's lesson: tone and writing steps as Review's kinds, suspended or not", async () => {
  const { catalog, settings } = await catalogFor();
  const steps = (word, newWord = true) => catalog.lessonStepsFor(word, { newWord, script: 'traditional' });
  assert.deepEqual(steps(STUDY), ['meet', 'tone', 'trace', 'outline', 'test']);
  assert.deepEqual(steps(STUDY, false), ['tone', 'trace', 'outline', 'test']);
  // Suspended, a card is still taught (the owner, 2026-12-02).
  assert.deepEqual(steps({ ...STUDY, suspended: ['writing', 'tone'] }), ['meet', 'tone', 'trace', 'outline', 'test']);
  // Switched off, it is not.
  settings.enabledTypes = ['meaning', 'pinyin'];
  assert.deepEqual(steps(STUDY), ['meet']);
  settings.enabledTypes = [...CARD_TYPES];
  // A radical has no tone card, so no tone step either.
  assert.deepEqual(steps(RADICAL), ['meet', 'trace', 'outline', 'test']);
  // No stroke data in the script it is to be written in.
  catalog.markUnwritable(STUDY, 'traditional');
  assert.deepEqual(steps(STUDY), ['meet', 'tone']);
  assert.ok(writes(catalog.lessonStepsFor(STUDY, { newWord: true, script: 'simplified' })));
});

test("a sentence's lesson writes the word in its gap, its writing card suspended or not", async () => {
  const { catalog, settings } = await catalogFor();
  const steps = (sentence) => catalog.lessonStepsFor(sentence, { newWord: true, script: 'traditional' });
  assert.deepEqual(steps(SENTENCE), ['meet', 'read', 'outline', 'test']);
  assert.deepEqual(steps({ ...SENTENCE, suspended: ['writing'] }), ['meet', 'read', 'outline', 'test']);
  // Not when its writing card asks for the whole sentence, or there is no
  // gap, or sentence writing is off.
  assert.deepEqual(steps({ ...SENTENCE, cloze: undefined }), ['meet', 'read']);
  settings.sentenceWriting = 'sentence';
  assert.deepEqual(steps(SENTENCE), ['meet', 'read']);
  settings.sentenceWriting = 'off';
  assert.deepEqual(steps(SENTENCE), ['meet', 'read']);
});

test('the lesson and Review agree, apart from suspended cards', async () => {
  const words = [STUDY, YOU, RADICAL, { ...STUDY, id: '學習|xue2', pinyin: 'xue2' }];
  for (const enabledTypes of [[...CARD_TYPES], ['meaning'], ['tone'], ['writing']]) {
    const { catalog } = await catalogFor({ enabledTypes });
    catalog.markUnwritable(YOU, 'traditional');
    for (const word of words) {
      const steps = catalog.lessonStepsFor(word, { newWord: true, script: 'traditional' });
      assert.equal(writes(steps), catalog.hasCardType(word, 'writing'), `${word.id} writing, ${enabledTypes}`);
      assert.equal(steps.includes('tone'), catalog.hasCardType(word, 'tone'), `${word.id} tone, ${enabledTypes}`);
    }
  }
});

test('taught in Learn: learned there, and no writing card already studied in the other script', async () => {
  const { catalog } = await catalogFor();
  const learned = { ...STUDY, learnedAt: 1 };
  assert.equal(catalog.taughtInLearn(STUDY, new Map()), false);
  assert.equal(catalog.taughtInLearn(learned, new Map()), true);
  const otherWriting = new Map([[cardIdFor(learned, 'writing', 'simplified'), {}]]);
  assert.equal(catalog.taughtInLearn(learned, otherWriting), false);
  // A word written alike has one writing card for both scripts.
  assert.equal(catalog.taughtInLearn({ ...YOU, learnedAt: 1 }, new Map([[cardIdFor(YOU, 'writing', 'simplified'), {}]])), true);
});
