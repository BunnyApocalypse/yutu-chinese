// Tests for src/studyData.js: the one copy of words, cards and decks held in
// memory, read from a store that keeps them in memory instead of IndexedDB.
//
// Run with: npm test

import test from 'node:test';
import assert from 'node:assert/strict';

import { createStudyData } from '../src/studyData.js';

const STUDY = { id: '學習|xue2xi2', traditional: '學習', order: 2 };
const YOU = { id: '你|ni3', traditional: '你', order: 1 };
const GOOD = { id: '好|hao3', traditional: '好', order: 3 };
const card = (word, type) => ({ id: `${word.id}#${type}`, wordId: word.id });
const DECK = { id: 'deck', name: 'Chinese' };

// A store holding records in memory, as db.js holds them in IndexedDB.
// `wait`, if set, is a promise each read waits for (to overlap changes).
function memoryStore({ words = [], cards = [], decks = [] } = {}) {
  const store = {
    words: new Map(words.map((word) => [word.id, word])),
    cards: new Map(cards.map((each) => [each.id, each])),
    decks,
    reads: 0,
    wait: null,
    async readAll() {
      store.reads += 1;
      await store.wait;
      return { words: [...store.words.values()], cards: [...store.cards.values()], decks: store.decks };
    },
    async readWord(word) {
      store.reads += 1;
      await store.wait;
      return {
        word: store.words.get(word.id),
        cards: [...store.cards.values()].filter((each) => each.wordId === word.id),
      };
    },
  };
  return store;
}

function dataWith(records) {
  const store = memoryStore(records);
  const data = createStudyData({ store });
  const notices = [];
  data.onChange((notice) => notices.push(notice));
  return { store, data, notices };
}

test('reload: everything read, the words in list order, the screens told', async () => {
  const { data, notices } = dataWith({ words: [STUDY, GOOD, YOU], cards: [card(YOU, 'writing')], decks: [DECK] });
  assert.equal(data.loaded(), false);
  await data.reload();
  assert.equal(data.loaded(), true);
  assert.deepEqual(
    data.words().map((word) => word.id),
    [YOU.id, STUDY.id, GOOD.id],
  );
  assert.equal(data.word(YOU.id), YOU);
  assert.equal(data.cards().get(`${YOU.id}#writing`).wordId, YOU.id);
  assert.deepEqual(data.cardList(), [card(YOU, 'writing')]);
  assert.deepEqual(data.decks(), [DECK]);
  assert.deepEqual(notices, [{ everything: true }]);
});

test('reload: the cards Map stays the same object, the word list is a new one', async () => {
  const { store, data } = dataWith({ words: [YOU], cards: [card(YOU, 'writing')] });
  await data.reload();
  const map = data.cards();
  const list = data.words();
  store.cards.set(`${YOU.id}#tone`, card(YOU, 'tone'));
  await data.reload();
  assert.equal(data.cards(), map);
  assert.equal(map.size, 2);
  assert.notEqual(data.words(), list);
  assert.equal(data.cardList().length, 2);
});

test('reloadWord: one word and its cards read again, the rest left as held', async () => {
  const { store, data, notices } = dataWith({ words: [YOU, STUDY], cards: [card(YOU, 'writing')] });
  await data.reload();
  // Saved meanwhile, but not told: stays as held.
  store.words.set(STUDY.id, { ...STUDY, meaning: 'changed elsewhere' });
  const edited = { ...YOU, meaning: 'you' };
  store.words.set(YOU.id, edited);
  store.cards.set(`${YOU.id}#tone`, card(YOU, 'tone'));
  const reads = store.reads;
  await data.reloadWord(edited);
  assert.equal(store.reads, reads + 1);
  assert.equal(data.word(YOU.id).meaning, 'you');
  assert.equal(data.word(STUDY.id).meaning, undefined);
  assert.equal(data.cards().size, 2);
  assert.deepEqual(notices.at(-1), { changed: [YOU.id], gone: [], kept: false });
});

test('reloadWord: a word renamed goes under its old ID, with its old cards', async () => {
  const { store, data, notices } = dataWith({ words: [YOU, STUDY], cards: [card(YOU, 'writing'), card(STUDY, 'writing')] });
  await data.reload();
  const renamed = { ...YOU, id: '妳|ni3', traditional: '妳' };
  store.words.delete(YOU.id);
  store.cards.delete(`${YOU.id}#writing`);
  store.words.set(renamed.id, renamed);
  store.cards.set(`${renamed.id}#writing`, card(renamed, 'writing'));
  await data.reloadWord(renamed, YOU.id);
  assert.deepEqual(
    data.words().map((word) => word.id),
    [renamed.id, STUDY.id],
  );
  assert.equal(data.word(YOU.id), undefined);
  assert.deepEqual([...data.cards().keys()].sort(), [`${STUDY.id}#writing`, `${renamed.id}#writing`].sort());
  assert.deepEqual(notices.at(-1), { changed: [renamed.id], gone: [YOU.id], kept: false });
});

test('reloadWord: a word removed is gone, with its cards', async () => {
  const { store, data, notices } = dataWith({ words: [YOU, STUDY], cards: [card(YOU, 'writing')] });
  await data.reload();
  store.words.delete(YOU.id);
  store.cards.clear();
  await data.reloadWord(YOU);
  assert.deepEqual(
    data.words().map((word) => word.id),
    [STUDY.id],
  );
  assert.equal(data.cards().size, 0);
  assert.deepEqual(notices.at(-1), { changed: [], gone: [YOU.id], kept: false });
});

test('reloadWord before anything was read reads everything', async () => {
  const { data, notices } = dataWith({ words: [YOU, STUDY] });
  await data.reloadWord(YOU);
  assert.equal(data.words().length, 2);
  assert.deepEqual(notices, [{ everything: true }]);
});

test('keep: saved records put in place at once, a removed word not brought back', async () => {
  const { data, notices } = dataWith({ words: [YOU, STUDY], cards: [card(YOU, 'writing'), card(YOU, 'tone')] });
  await data.reload();
  const before = data.words();
  const learned = { ...STUDY, learnedAt: 5 };
  const ghost = { ...GOOD, learnedAt: 5 };
  data.keep({ words: [learned, ghost], cards: [card(STUDY, 'writing')], goneCardIds: [`${YOU.id}#tone`] });
  assert.notEqual(data.words(), before);
  assert.equal(data.word(STUDY.id), learned);
  assert.equal(data.word(GOOD.id), undefined);
  assert.deepEqual([...data.cards().keys()].sort(), [`${STUDY.id}#writing`, `${YOU.id}#writing`].sort());
  assert.equal(data.cardList().length, 2);
  assert.deepEqual(notices.at(-1), { changed: [STUDY.id, GOOD.id], gone: [], kept: true });
});

test('changes asked for together are put in place in order, the last read winning', async () => {
  const { store, data, notices } = dataWith({ words: [YOU] });
  await data.reload();
  let release;
  store.wait = new Promise((resolve) => {
    release = resolve;
  });
  const first = { ...YOU, meaning: 'first' };
  store.words.set(YOU.id, first);
  const one = data.reloadWord(first);
  const all = data.reload();
  let settled = false;
  data.settled().then(() => {
    settled = true;
  });
  await Promise.resolve();
  assert.equal(settled, false);
  store.words.set(YOU.id, { ...YOU, meaning: 'second' });
  release();
  await Promise.all([one, all]);
  await data.settled();
  assert.equal(settled, true);
  assert.equal(data.word(YOU.id).meaning, 'second');
  assert.deepEqual(notices.slice(-2), [{ changed: [YOU.id], gone: [], kept: false }, { everything: true }]);
});

test('beforeReading: what is held unsaved is saved before anything is read', async () => {
  const { store, data } = dataWith({ words: [YOU] });
  await data.reload();
  const known = { ...YOU, learnedAt: 9 };
  data.keep({ words: [known] });
  // Held, not saved: a reload would bring the word back unlearned...
  data.beforeReading(async () => {
    store.words.set(known.id, known);
  });
  // ...unless it is saved first.
  await data.reload();
  assert.equal(data.word(YOU.id).learnedAt, 9);
});

test('a change that fails doesn\'t stop the next', async () => {
  const { store, data } = dataWith({ words: [YOU] });
  const readAll = store.readAll;
  store.readAll = async () => {
    throw new Error('read failed');
  };
  await assert.rejects(data.reload(), /read failed/);
  store.readAll = readAll;
  await data.reload();
  assert.equal(data.words().length, 1);
});

test('the screens are told one after another, each waited for', async () => {
  const { data } = dataWith({ words: [YOU] });
  const order = [];
  data.onChange(async () => {
    await new Promise((resolve) => setTimeout(resolve, 5));
    order.push('first');
  });
  data.onChange(() => order.push('second'));
  await data.reload();
  assert.deepEqual(order, ['first', 'second']);
});
