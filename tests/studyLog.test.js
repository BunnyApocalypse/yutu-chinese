// Tests for src/studyLog.js: what is saved when the learner answers, with
// the records kept in memory instead of IndexedDB.
//
// Run with: npm test

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { createStudyLog, verdictsFor } from '../src/studyLog.js';
import { createCardCatalog } from '../src/cardCatalog.js';
import { CARD_TYPES, cardIdFor } from '../src/session.js';
import { gradeOptions, replay, AGAIN, GOOD, EASY } from '../src/scheduler.js';

const toneTable = JSON.parse(fs.readFileSync('data/cedict/tones.json', 'utf8'));

const STUDY = { id: '學習|xue2xi2', traditional: '學習', simplified: '学习', pinyin: 'xue2xi2' };
const YOU = { id: '你|ni3', traditional: '你', simplified: '你', pinyin: 'ni3' };

const NOW = Date.UTC(2026, 11, 2, 12);
// The time the in-memory store stamps on a word it saves, as putAll does.
const SAVED_AT = NOW + 1;

// A store that keeps everything in memory, like db.js's functions.
function memoryStore() {
  const words = new Map();
  const cards = new Map();
  const reviews = new Map();
  const stamped = (word) => ({ ...word, changedAt: SAVED_AT });
  return {
    words,
    cards,
    reviews,
    async saveReview(card, review, onStored = () => null) {
      const saved = onStored(cards.get(card.id)) ?? { card, review };
      cards.set(saved.card.id, saved.card);
      reviews.set(saved.review.id, saved.review);
      return saved;
    },
    async saveKnown(entries) {
      return entries.map(({ word, cards: newCards, reviews: newReviews }) => {
        for (const card of newCards) {
          cards.set(card.id, card);
        }
        for (const review of newReviews) {
          reviews.set(review.id, review);
        }
        const saved = stamped(word);
        words.set(saved.id, saved);
        return saved;
      });
    },
    async saveWord(word) {
      const saved = stamped(word);
      words.set(saved.id, saved);
      return saved;
    },
    async startCardsOver(word, ids) {
      for (const id of ids) {
        cards.delete(id);
      }
      const saved = stamped(word);
      words.set(saved.id, saved);
      return saved;
    },
  };
}

// A study log over a memory store and a real catalog; `more` changes the
// settings, which a test can also change in place.
async function logWith(more = {}) {
  const settings = {
    script: 'traditional',
    bothScripts: false,
    pronunciation: 'mainlandOnly',
    enabledTypes: [...CARD_TYPES],
    sentenceReading: true,
    sentenceWriting: 'word',
    otherScript: 'off',
    otherScriptTypes: ['meaning', 'pinyin'],
    leechAction: 'flag',
    leechLapses: 3,
    ...more,
  };
  const catalog = createCardCatalog({ getSettings: () => settings, loadToneTable: async () => toneTable });
  await catalog.load();
  const store = memoryStore();
  let count = 0;
  const log = createStudyLog({ store, catalog, getSettings: () => settings, newId: () => `r${++count}`, now: () => NOW });
  return { log, store, settings };
}

// What answering a card with `grade` would offer, as on the buttons.
const outcomeOf = (card, grade, time) => gradeOptions(card ? card.fsrsState : null, new Date(time))[grade];

test("a card's first answer: the card and its review, saved together", async () => {
  const { log, store } = await logWith();
  const time = NOW - 5000;
  const outcome = outcomeOf(null, GOOD, time);
  const { card, review, suspended } = await log.record({
    word: STUDY,
    type: 'meaning',
    card: null,
    grade: GOOD,
    outcome,
    suggestedGrade: null,
    time,
    duration: 4200,
    details: { answerShown: true },
  });
  assert.equal(card.id, cardIdFor(STUDY, 'meaning', 'traditional'));
  assert.equal(card.firstReviewedAt, time);
  assert.equal(card.lastReviewedAt, time);
  assert.deepEqual(card.fsrsState, outcome.fsrsState);
  assert.deepEqual(review, {
    id: 'r1',
    cardId: card.id,
    wordId: STUDY.id,
    type: 'meaning',
    time,
    grade: GOOD,
    suggestedGrade: null,
    script: 'traditional',
    log: outcome.log,
    answerShown: true,
    duration: 4200,
  });
  assert.equal(suspended, null);
  assert.deepEqual(store.cards.get(card.id), card);
  assert.deepEqual(store.reviews.get('r1'), review);
});

test('a later answer keeps when the card was first reviewed; no time, no duration', async () => {
  const { log } = await logWith();
  const first = await log.record({
    word: STUDY, type: 'pinyin', card: null, grade: GOOD, outcome: outcomeOf(null, GOOD, NOW - 9e7), time: NOW - 9e7, duration: null,
  });
  const { card, review } = await log.record({
    word: STUDY, type: 'pinyin', card: first.card, grade: GOOD, outcome: outcomeOf(first.card, GOOD, NOW), time: NOW, duration: null,
  });
  assert.equal(card.firstReviewedAt, NOW - 9e7);
  assert.equal(card.lastReviewedAt, NOW);
  assert.equal('duration' in review, false);
});

test('a writing card is kept per script; one in the other script has its own ID', async () => {
  const { log, settings } = await logWith();
  settings.script = 'simplified';
  const own = await log.record({ word: STUDY, type: 'writing', card: null, grade: GOOD, outcome: outcomeOf(null, GOOD, NOW), time: NOW });
  assert.equal(own.card.id, `${cardIdFor(STUDY, 'writing', 'traditional')}#simplified`);
  assert.equal(own.review.script, 'simplified');
  const other = await log.record({
    word: STUDY, type: 'meaning', card: null, other: true, script: 'traditional', grade: GOOD, outcome: outcomeOf(null, GOOD, NOW), time: NOW,
  });
  assert.equal(other.card.id, `${STUDY.id}#meaning#in-traditional`);
  assert.equal(other.review.script, 'traditional');
});

test("a word of one character: the grade is its verdict; a longer word's verdicts stay", async () => {
  assert.deepEqual(verdictsFor('writing', AGAIN, [true]), [false]);
  assert.deepEqual(verdictsFor('writing', GOOD, [false]), [true]);
  assert.deepEqual(verdictsFor('writing', AGAIN, [true, true]), [true, true]);
  assert.deepEqual(verdictsFor('tone', AGAIN, [true]), [true], 'a tone card keeps its own');
  assert.equal(verdictsFor('meaning', GOOD, undefined), undefined);

  const { log } = await logWith();
  const { review } = await log.record({
    word: YOU, type: 'writing', card: null, grade: AGAIN, outcome: outcomeOf(null, AGAIN, NOW), time: NOW,
    details: { passedPerChar: [true], hintPerChar: [false] },
  });
  assert.deepEqual(review.passedPerChar, [false]);
  assert.deepEqual(review.hintPerChar, [false]);
});

test('forgotten once too often: suspended with the setting, only pointed out without', async () => {
  // A card forgotten twice, forgotten a third time (the setting: 3).
  const before = { id: cardIdFor(STUDY, 'tone', 'traditional'), wordId: STUDY.id, type: 'tone', firstReviewedAt: 0, lastReviewedAt: 0, fsrsState: { lapses: 2 } };
  const outcome = { due: new Date(NOW), fsrsState: { lapses: 3 }, log: {} };
  const answer = { word: STUDY, type: 'tone', card: before, grade: AGAIN, outcome, time: NOW };

  const flagging = await logWith();
  assert.equal((await flagging.log.record(answer)).suspended, null);
  assert.equal(flagging.store.words.size, 0);

  const suspending = await logWith({ leechAction: 'suspend' });
  const { suspended } = await suspending.log.record(answer);
  assert.deepEqual(suspended, { ...STUDY, suspended: ['tone'], changedAt: SAVED_AT });
  assert.deepEqual(suspending.store.words.get(STUDY.id), suspended);
  // Not again for a card that was not forgotten this time.
  const right = await suspending.log.record({ ...answer, word: suspended, card: { ...before, lastReviewedAt: NOW, fsrsState: { lapses: 3 } }, grade: GOOD });
  assert.equal(right.suspended, null);
});

test('a correction: the same review under its own ID and time, the card worked out again from before', async () => {
  const { log, store } = await logWith();
  const time = NOW - 60000;
  const answered = await log.record({
    word: YOU, type: 'writing', card: null, grade: GOOD, outcome: outcomeOf(null, GOOD, time), time,
    details: { passedPerChar: [true] },
  });
  const entry = { type: 'writing', cardBefore: null, card: answered.card, review: answered.review };
  const { card, review } = await log.correct(entry, AGAIN, [true]);
  const again = outcomeOf(null, AGAIN, time);
  assert.equal(review.id, answered.review.id);
  assert.equal(review.time, time);
  assert.equal(review.grade, AGAIN);
  assert.deepEqual(review.passedPerChar, [false], 'one character: the grade is its verdict');
  assert.equal(review.correctedAt, NOW);
  assert.deepEqual(review.log, again.log);
  assert.equal(card.id, answered.card.id);
  assert.equal(card.firstReviewedAt, time);
  assert.deepEqual(card.fsrsState, again.fsrsState);
  assert.equal(store.reviews.size, 1, 'saved in place of the first, not beside it');
  assert.deepEqual(store.reviews.get(review.id), review);
  assert.deepEqual(store.cards.get(card.id), card);
});

test('a correction keeps extra fields given and verdicts of a longer word', async () => {
  const { log } = await logWith();
  const answered = await log.record({
    word: STUDY, type: 'tone', card: null, grade: GOOD, outcome: outcomeOf(null, GOOD, NOW), time: NOW,
    details: { passedPerChar: [true, true], variantPerChar: [true, false] },
  });
  const entry = { type: 'tone', cardBefore: null, card: answered.card, review: answered.review };
  const { review } = await log.correct(entry, AGAIN, [false, true], { variantPerChar: [false, false] });
  assert.deepEqual(review.passedPerChar, [false, true]);
  assert.deepEqual(review.variantPerChar, [false, false]);
});

test('"I know this word": built first, saved when asked, the word as saved', async () => {
  const { log, store } = await logWith();
  const known = log.known(STUDY, []);
  assert.equal(store.reviews.size, 0, 'not saved yet');
  assert.equal(known.word.learnedAt, NOW);
  assert.deepEqual(known.cards.map((card) => card.type).sort(), [...CARD_TYPES].sort());
  assert.ok(known.reviews.every((review) => review.grade === EASY && review.markedKnown && review.script === 'traditional'));
  const saved = await log.saveKnown(known);
  assert.deepEqual(saved.word, { ...known.word, changedAt: SAVED_AT });
  assert.equal(store.reviews.size, CARD_TYPES.length);
  assert.equal(store.cards.size, CARD_TYPES.length);
});

test('"I know this word" leaves out suspended kinds and cards already studied', async () => {
  const { log } = await logWith();
  const word = { ...STUDY, suspended: ['tone'] };
  const studied = { id: cardIdFor(STUDY, 'meaning', 'traditional'), wordId: STUDY.id, type: 'meaning' };
  const known = log.known(word, [studied]);
  assert.deepEqual(known.cards.map((card) => card.type).sort(), ['pinyin', 'writing']);
});

test("a word's lesson finished: learned, with how long it took", async () => {
  const { log, store } = await logWith();
  const learned = await log.learned(STUDY, 30000);
  assert.deepEqual(learned, { ...STUDY, learnedAt: NOW, learnDuration: 30000, changedAt: SAVED_AT });
  assert.deepEqual(store.words.get(STUDY.id), learned);
  assert.equal('learnDuration' in (await log.learned(YOU, null)), false);
});

test("other-script forms: noted as learned, or read and their cards known", async () => {
  const { log, store } = await logWith({ otherScript: 'all', otherScriptTypes: ['meaning', 'pinyin'] });
  const looked = await log.formsLearned(STUDY, [], false);
  assert.deepEqual(looked, { word: { ...STUDY, formsLearnedAt: NOW, changedAt: SAVED_AT }, cards: [], reviews: [] });
  assert.equal(store.cards.size, 0);

  const read = await log.formsLearned(STUDY, [], true);
  assert.equal(read.word.formsLearnedAt, NOW);
  assert.equal(read.word.changedAt, SAVED_AT);
  assert.deepEqual(read.cards.map((card) => card.id).sort(), [`${STUDY.id}#meaning#in-simplified`, `${STUDY.id}#pinyin#in-simplified`]);
  assert.ok(read.reviews.every((review) => review.markedKnown && review.script === 'simplified'));
  assert.equal(store.cards.size, 2);
});

test('suspending and starting over: the word as saved, and the cards removed', async () => {
  const { log, store } = await logWith();
  assert.deepEqual(await log.suspend({ ...STUDY, changedAt: 5 }, 'pinyin'), { ...STUDY, suspended: ['pinyin'], changedAt: SAVED_AT });

  const writing = cardIdFor(STUDY, 'writing', 'traditional');
  store.cards.set(writing, { id: writing });
  store.cards.set(`${writing}#simplified`, { id: `${writing}#simplified` });
  const meaning = cardIdFor(STUDY, 'meaning', 'traditional');
  store.cards.set(meaning, { id: meaning });
  const { word, cardIds } = await log.startOver(STUDY, 'writing');
  assert.deepEqual(word, { ...STUDY, startedOverAt: { writing: NOW }, changedAt: SAVED_AT });
  assert.ok(cardIds.includes(writing) && cardIds.includes(`${writing}#simplified`));
  assert.deepEqual([...store.cards.keys()], [meaning], 'only the writing cards go');
});

// The app open in two tabs, each with its own copy of the cards: the answer
// given in the second must not undo the first (2026-12-27).
test('an answer goes on from the card as stored, graded in another tab since it was read', async () => {
  const { log, store } = await logWith();
  const DAY = 24 * 60 * 60 * 1000;
  const answer = (card, grade, time) => {
    const outcome = gradeOptions(card?.fsrsState ?? null, new Date(time))[grade];
    return log.record({ word: YOU, type: 'meaning', card, grade, outcome, suggestedGrade: grade, time, duration: 1000, details: {} });
  };
  const { card: read } = await answer(null, GOOD, NOW - 40 * DAY);
  const { card: missed } = await answer(read, AGAIN, NOW);
  // The other tab still has the card as `read`.
  const later = await answer(read, GOOD, NOW + 60 * 1000);
  const reviews = [...store.reviews.values()];
  assert.equal(reviews.length, 3);
  assert.deepEqual({ fsrsState: later.card.fsrsState, due: later.card.due }, replay(reviews));
  assert.deepEqual(store.cards.get(missed.id), later.card);
  assert.deepEqual(later.review.log, gradeOptions(missed.fsrsState, new Date(NOW + 60 * 1000))[GOOD].log);

  // An answer finished before the other tab's: the card stays as stored.
  const early = await answer(read, GOOD, NOW + 30 * 1000);
  assert.deepEqual(early.card, later.card);
  assert.equal(store.reviews.size, 4);
});
