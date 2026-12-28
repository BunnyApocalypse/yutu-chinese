// Tests for src/newHskDecks.js: what someone with decks of the old HSK 3.0
// list is offered of the new one.
//
// Run with: npm test

import test from 'node:test';
import assert from 'node:assert/strict';

import { levelsToOffer, wordsPutFirst, settingsForNewDecks } from '../src/newHskDecks.js';

const decks = (...ids) => ids.map((id) => ({ id }));

test('the levels offered are those with an old deck and no new one, lowest first', () => {
  assert.deepEqual(levelsToOffer(decks('hsk-3.0/7-9', 'hsk-3.0/2', 'hsk-3.0/2/01', 'hsk-3.0/1', 'tocfl/3')), ['1', '2', '7-9']);
  assert.deepEqual(levelsToOffer(decks('hsk-3.0/1', 'hsk-3.0/2', 'hsk-2025/1')), ['2']);
  assert.deepEqual(levelsToOffer(decks('hsk-2.0/1', 'tocfl/1', 'chinese')), []);
});

test("the new decks' words still to be learned go first, in the list's order", () => {
  const entry = (level, char, pinyin) => ({ level, traditional: char, simplified: char, pinyin });
  const word = (char, pinyin, order, more = {}) => ({ id: `${char}|${pinyin}`, traditional: char, simplified: char, pinyin, order, ...more });
  const entries = [entry('1', '一', 'yi1'), entry('1', '二', 'er4'), entry('1', '三', 'san1'), entry('2', '四', 'si4')];
  const words = [
    word('百', 'bai3', -3), // waiting, on no new deck
    word('三', 'san1', 5),
    word('二', 'er4', 6, { learnedAt: 1 }),
    word('一', 'yi1', 9),
    word('四', 'si4', 10), // of a level not chosen
  ];
  const moved = wordsPutFirst(entries, ['1'], words, new Map());
  assert.deepEqual(moved.map((each) => [each.id, each.order]), [['一|yi1', -5], ['三|san1', -4]]);
  assert.deepEqual(wordsPutFirst([], ['1'], words, new Map()), []);
});

test('Learn and Review follow from an old deck to the new one', () => {
  const settings = { studyDeck: 'hsk-3.0/1/03', reviewDecks: ['hsk-3.0/1', 'hsk-3.0/2', 'mine'] };
  assert.deepEqual(settingsForNewDecks(settings, ['1'], true), {
    studyDeck: 'hsk-2025/1',
    reviewDecks: ['hsk-3.0/1', 'hsk-3.0/2', 'mine', 'hsk-2025/1'],
  });
  // Not asked to come first: Learn stays with the old deck.
  assert.equal(settingsForNewDecks(settings, ['1'], false).studyDeck, undefined);
  // All decks, or others: nothing to change.
  assert.deepEqual(settingsForNewDecks({ studyDeck: '', reviewDecks: [] }, ['1'], true), {});
  assert.deepEqual(settingsForNewDecks({ studyDeck: 'mine', reviewDecks: ['tocfl/1'] }, ['1'], true), {});
});
