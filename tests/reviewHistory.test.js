// Tests for src/reviewHistory.js: the past reviews held in memory and what is
// worked out from them, read from a store in memory instead of IndexedDB.
// How each thing is worked out is tested with leeches.js and streak.js; here,
// that it is right after every kind of change.
//
// Run with: npm test

import test from 'node:test';
import assert from 'node:assert/strict';

import { createReviewHistory } from '../src/reviewHistory.js';
import { createStudyData } from '../src/studyData.js';
import { findLeeches } from '../src/leeches.js';

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
// Noon, well inside a study day.
const NOON = new Date(2026, 11, 20, 12).getTime();

const word = (traditional, extra = {}) => ({ id: `${traditional}|x`, traditional, simplified: traditional, pinyin: 'x', order: 1, ...extra });
const BIG = word('大');
const SIZE = word('大小');
// A writing card forgotten eight times.
const leech = (of) => ({
  id: `${of.id}#writing`,
  wordId: of.id,
  type: 'writing',
  firstReviewedAt: NOON - 100 * DAY,
  lastReviewedAt: NOON - 3 * DAY,
  fsrsState: { state: 2, lapses: 8 },
});
let made = 0;
const review = (of, extra = {}) => ({
  id: `r${++made}`,
  cardId: `${of.id}#writing`,
  wordId: of.id,
  type: 'writing',
  script: 'traditional',
  time: NOON - MINUTE,
  grade: 3,
  ...extra,
});

const SETTINGS = { leechLapses: 6, leechBudget: true, leechesPerDay: 1, knownChars: [], streakCards: 1, streakWords: 1 };

// A history over `reviews` (the store's own list, which a test may add to).
function historyOf(reviews, { words = [BIG, SIZE], cards = [leech(BIG), leech(SIZE)], settings = SETTINGS } = {}) {
  const store = {
    reviews,
    readings: 0,
    wait: null, // a promise each reading waits for
    async readInParts(onPart) {
      store.readings += 1;
      const found = [...store.reviews];
      await store.wait;
      onPart(found.slice(0, 1));
      onPart(found.slice(1));
    },
    count: async () => store.reviews.length,
  };
  const data = {
    words: () => words,
    word: (id) => words.find((each) => each.id === id),
    cards: () => new Map(cards.map((card) => [card.id, card])),
    cardList: () => cards,
    onChange() {},
  };
  const history = createReviewHistory({ store, data, getSettings: () => settings, now: () => NOON });
  return { history, store };
}

test('reads the reviews once, and again only when some were saved elsewhere', async () => {
  const { history, store } = historyOf([review(BIG)]);
  assert.equal(history.isRead(), false);
  assert.equal((await history.list()).length, 1);
  assert.equal(history.isRead(), true);
  await history.list();
  assert.equal(store.readings, 1);
  // Saved here: told, not read again.
  const saved = review(SIZE);
  store.reviews.push(saved);
  history.add([saved]);
  assert.equal((await history.list()).length, 2);
  assert.equal(store.readings, 1);
  // By an import: found by the count.
  store.reviews.push(review(SIZE));
  assert.equal((await history.list()).length, 3);
  assert.equal(store.readings, 2);
});

test('gives a new list after a change, and the same one without', async () => {
  const first = review(BIG);
  const { history, store } = historyOf([first]);
  const list = await history.list();
  assert.equal(await history.list(), list);
  store.reviews[0] = { ...first, grade: 1 };
  history.correct(store.reviews[0]);
  const after = await history.list();
  assert.notEqual(after, list);
  assert.equal(after[0].grade, 1);
  assert.equal(list[0].grade, 3);
});

test('keeps a review saved or corrected while the reviews are being read', async () => {
  const first = review(BIG, { grade: 1 });
  const { history, store } = historyOf([first]);
  let go;
  store.wait = new Promise((resolve) => {
    go = resolve;
  });
  const reading = history.refresh();
  await new Promise((resolve) => setImmediate(resolve)); // the reading begins
  const saved = review(SIZE);
  history.add([saved]);
  history.correct({ ...first, grade: 3 });
  store.reviews.push(saved);
  go();
  await reading;
  const list = await history.list();
  assert.deepEqual(list.map(({ id, grade }) => [id, grade]), [[first.id, 3], [saved.id, 3]]);
});

test("a leech missed takes a place in the day's budget, and gives it back when corrected", async () => {
  const { history } = historyOf([]);
  await history.refresh();
  assert.equal(history.leechFitsToday(leech(SIZE)), true);
  const missed = review(BIG, { grade: 1 });
  history.add([missed]);
  assert.equal(history.leechFitsToday(leech(SIZE)), false);
  assert.equal(history.beyondLeechBudget()(leech(SIZE)), true);
  assert.equal(history.beyondLeechBudget()(leech(BIG)), false);
  assert.deepEqual([...history.missedToday()], [`${BIG.id}#writing`]);
  // Looked back at, and changed to Good.
  history.correct({ ...missed, grade: 3 });
  assert.equal(history.leechFitsToday(leech(SIZE)), true);
  assert.equal(history.beyondLeechBudget()(leech(SIZE)), false);
  assert.equal(history.missedToday().size, 0);
});

test('with the budget off, no leech is beyond it', async () => {
  const { history } = historyOf([review(BIG, { grade: 1 })], { settings: { ...SETTINGS, leechBudget: false } });
  await history.refresh();
  assert.equal(history.leechFitsToday(leech(SIZE)), true);
  assert.equal(history.beyondLeechBudget()(leech(SIZE)), false);
});

test('a leech is tamed by the reviews, and one again when its grade is corrected', async () => {
  const miss = review(BIG, { time: NOON - 20 * DAY, grade: 1 });
  const tamedCard = { ...leech(BIG), lastReviewedAt: NOON - DAY };
  const { history } = historyOf([miss], { cards: [tamedCard] });
  // Before the reviews are read, by the lapses alone.
  assert.equal(history.isLeech(tamedCard), true);
  await history.refresh();
  assert.equal(history.isLeech(tamedCard), false);
  const recent = review(BIG, { time: NOON - DAY });
  history.add([recent]);
  assert.equal(history.isLeech(tamedCard), false);
  history.correct({ ...recent, grade: 1 });
  assert.equal(history.isLeech(tamedCard), true);
});

test('the streak counts the days before from the reading, and today as it goes', async () => {
  const { history } = historyOf([review(BIG, { time: NOON - DAY }), review(BIG, { time: NOON - 2 * DAY })]);
  await history.refresh();
  const before = history.streak(NOON);
  history.add([review(SIZE)]);
  const after = history.streak(NOON);
  assert.equal(after.current, before.current + 1);
  // The next day, no reading of that day to go by: counted afresh.
  assert.equal(history.streak(NOON + DAY).current, after.current);
});

test('"What are tones?" is offered until three tone cards are graded', async () => {
  const tone = (extra) => review(BIG, { cardId: `${BIG.id}#tone`, type: 'tone', ...extra });
  const { history } = historyOf([tone(), tone({ markedKnown: true })]);
  assert.equal(history.newToTones(), false); // not read yet
  await history.refresh();
  assert.equal(history.newToTones(), true);
  history.add([tone(), tone()]);
  assert.equal(history.newToTones(), false);
});

test('the list says as much about leeches as the whole reviews', async () => {
  const reviews = [
    ...[1, 2, 3, 4].map((days) => review(SIZE, { time: NOON - days * DAY, grade: 1, passedPerChar: [true, false], drawings: ['…'] })),
    ...[1, 2, 3].map((days) => review(BIG, { time: NOON - days * DAY, passedPerChar: [true] })),
  ];
  const words = [BIG, SIZE, word('小')];
  const cards = [leech(SIZE), { ...leech(BIG), fsrsState: { state: 2, lapses: 0 } }];
  const { history } = historyOf(reviews, { words, cards });
  const found = findLeeches(words, cards, await history.list(), 6);
  assert.deepEqual(found, findLeeches(words, cards, reviews, 6));
  assert.deepEqual(found[0].missedChar, { char: '小', missed: 4, of: 4 });
});

test("a word renamed takes its reviews along, as many as before", async () => {
  const reviews = [review(BIG, { time: NOON - 20 * DAY, grade: 1 })];
  const renamed = { ...BIG, id: '大|da4' };
  const card = (of) => ({ ...leech(of), lastReviewedAt: NOON - DAY });
  const stored = { words: [BIG], cards: [card(BIG)] };
  const data = createStudyData({
    store: {
      readAll: async () => ({ ...stored, decks: [] }),
      readWord: async () => ({ word: stored.words[0], cards: stored.cards }),
    },
  });
  const store = {
    readings: 0,
    async readInParts(onPart) {
      store.readings += 1;
      onPart(reviews);
    },
    count: async () => reviews.length,
    ofWord: async (id) => reviews.filter((each) => each.wordId === id),
  };
  const history = createReviewHistory({ store, data, getSettings: () => SETTINGS, now: () => NOON });
  await data.reload();
  await history.refresh();
  assert.equal(history.isLeech(card(BIG)), false); // tamed
  // As renameWord in db.js leaves it.
  stored.words = [renamed];
  stored.cards = [card(renamed)];
  reviews[0] = { ...reviews[0], wordId: renamed.id, cardId: `${renamed.id}#writing` };
  await data.reloadWord(renamed, BIG.id);
  assert.equal(history.isLeech(card(renamed)), false);
  assert.deepEqual((await history.list()).map(({ wordId }) => wordId), [renamed.id]);
  // Only that word's reviews were read for it.
  assert.equal(store.readings, 1);
});

test('reads the reviews again when told some were changed elsewhere', async () => {
  const first = review(BIG, { grade: 1 });
  const { history, store } = historyOf([first]);
  await history.refresh();
  store.reviews[0] = { ...first, grade: 3 };
  history.outOfDate();
  assert.equal((await history.list())[0].grade, 3);
  await history.list();
  assert.equal(store.readings, 2);
});

// The gaps that planting bugs on purpose found (scripts/plant-bugs.js,
// 2026-12-27): each of these could be broken without a test failing.
test('until the reviews are read, the leeches missed today are told by the cards', () => {
  const missedNow = (of, minutes, extra = {}) => ({
    ...leech(of),
    lastReviewedAt: NOON - minutes * MINUTE,
    fsrsState: { state: 3, lapses: 6 },
    ...extra,
  });
  const beyond = (cards) => historyOf([], { cards }).history.beyondLeechBudget()(leech(SIZE));
  // One missed today, at exactly the lapses of a leech, takes the one place.
  assert.equal(beyond([missedNow(BIG, 5), leech(SIZE)]), true);
  // Not one missed yesterday, with fewer lapses, answered right since, or of another kind.
  assert.equal(beyond([missedNow(BIG, 24 * 60), leech(SIZE)]), false);
  assert.equal(beyond([missedNow(BIG, 5, { fsrsState: { state: 3, lapses: 5 } }), leech(SIZE)]), false);
  assert.equal(beyond([missedNow(BIG, 5, { fsrsState: { state: 2, lapses: 6 } }), leech(SIZE)]), false);
  assert.equal(beyond([missedNow(BIG, 5, { type: 'tone' }), leech(SIZE)]), false);
});

test('a miss of a card that is no leech takes no place in the budget', async () => {
  const few = { ...leech(BIG), fsrsState: { state: 2, lapses: 5 } };
  const { history } = historyOf([review(BIG, { grade: 1 })], { cards: [few, leech(SIZE)] });
  await history.refresh();
  assert.equal(history.leechFitsToday(leech(SIZE)), true);
});
