// Tests for grammar patterns: src/grammar.js, and the texts in
// data/grammar/patterns.json.
//
// Run with: npm test

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { patternsForWords, levelsFor, patternsByLevel, markedPieces, withGap, isPatternCard, questionOf, questionFor, newPatternCards, createPatternRound } from '../src/grammar.js';
import { createCardCatalog } from '../src/cardCatalog.js';
import { cardsOfWord } from '../src/cardManager.js';
import { CARD_TYPES } from '../src/session.js';
import { undeclaredFields } from '../src/wordRecord.js';

const patterns = JSON.parse(fs.readFileSync('data/grammar/patterns.json', 'utf8'));
const jiuCai = patterns.find((pattern) => pattern.id === 'jiu-cai');
const NOW = 1_800_000_000_000;

test('the patterns are complete, in both scripts', () => {
  const dictionary = new Set(
    fs.readFileSync('data/cedict/dictionary.tsv', 'utf8').split('\n').map((line) => line.split('\t')).map(([traditional, , pinyin]) => `${traditional}|${pinyin}`),
  );
  assert.equal(new Set(patterns.map((pattern) => pattern.id)).size, patterns.length);
  for (const pattern of patterns) {
    assert.ok(pattern.meaning && pattern.hsk, pattern.id);
    for (const id of pattern.words) {
      assert.ok(dictionary.has(id), `${id} is not in the dictionary`);
    }
    const texts = [pattern.title, ...pattern.formulas.flat(), ...pattern.explanation, ...pattern.examples, ...pattern.mistakes.flatMap((mistake) => [mistake.wrong, mistake.right, mistake.why]), ...pattern.seeAlso.filter((other) => !other.pattern), ...pattern.seeAlso.map((other) => other.why)];
    for (const other of pattern.seeAlso.filter((each) => each.pattern)) {
      assert.ok(patterns.some((each) => each.id === other.pattern) && other.pattern !== pattern.id, `${pattern.id} points to ${other.pattern}`);
    }
    for (const text of texts) {
      assert.ok(text.traditional && text.simplified, pattern.id);
      assert.equal(Array.from(text.traditional).length, Array.from(text.simplified).length, text.traditional);
    }
    for (const example of pattern.examples) {
      assert.ok(example.pinyin && example.english && example.source, example.traditional);
      assert.ok(markedPieces(example.traditional).some((piece) => piece.key), `${example.traditional} marks no word`);
    }
  }
});

test("each practice card's answer is the word its example marks, and can be chosen", () => {
  for (const pattern of patterns.filter((each) => each.practice)) {
    for (const card of pattern.practice.cards) {
      const { example, answer, choices, rule, compare } = questionOf(pattern, card);
      assert.ok(choices.includes(answer));
      assert.ok(rule.includes(answer));
      assert.deepEqual(markedPieces(example.traditional).filter((piece) => piece.key).map((piece) => piece.text), [answer]);
      if (compare) {
        assert.ok(!compare.traditional.includes(`*${answer}*`), 'the opposite sentence has the other word');
      }
    }
  }
});

test('a sentence is cut at its marked words, or given a gap there', () => {
  assert.deepEqual(markedPieces('他八點*才*起床。'), [
    { text: '他八點', key: false },
    { text: '才', key: true },
    { text: '起床。', key: false },
  ]);
  assert.equal(withGap('他八點*才*起床。'), '他八點＿＿起床。');
  assert.equal(markedPieces('*雖然*很累')[0].key, true);
});

test("a word's page links to its patterns, a pattern's card to its own", () => {
  const ids = (...given) => patternsForWords(patterns, ...given).map((pattern) => pattern.id);
  assert.deepEqual(ids(['才|cai2']), ['jiu-cai']);
  assert.deepEqual(ids(['把|ba4']), [], '把 bà, a handle');
  assert.deepEqual(ids([], { pattern: 'jiu-cai' }), ['jiu-cai']);
  assert.deepEqual(ids(['書|shu1'], { id: '書|shu1' }), []);
});

test('the list goes by HSK level or by Taiwan’s, lowest first, those not in it last', () => {
  assert.equal(levelsFor({ script: 'traditional', grammarLevels: '' }), 'tbcl');
  assert.equal(levelsFor({ script: 'simplified', grammarLevels: '' }), 'hsk');
  assert.equal(levelsFor({ script: 'traditional', grammarLevels: 'hsk' }), 'hsk');
  for (const by of ['hsk', 'tbcl']) {
    const groups = patternsByLevel(patterns, by);
    assert.equal(groups.flatMap((group) => group.patterns).length, patterns.length);
    assert.deepEqual(groups.map((group) => group.level), by === 'hsk' ? [1, 2, 3] : [1, 2, 3, null]);
  }
});

test('the uses of a word come at their own levels, the first use first', () => {
  const uses = (id) => patternsForWords(patterns, [id]).map((pattern) => [pattern.id, pattern.hsk]);
  assert.deepEqual(uses('了|le5').slice(0, 2), [['le-done', 1], ['le-change', 1]]);
  assert.deepEqual(uses('會|hui4'), [['hui-neng', 1], ['hui-will', 2]]);
  assert.deepEqual(uses('還|hai2'), [['dou-ye-hai', 1], ['hai-still', 2], ['bi-more', 3]]);
});

test("a pattern's cards become sentences with IDs of their own, added once", () => {
  const plainOne = { id: '他八點就起床了。|sentence', kind: 'sentence', order: 7 };
  const cards = newPatternCards(jiuCai, [plainOne], 'chinese', NOW);
  assert.equal(cards.length, 4, 'the same sentence studied as a plain one holds none back');
  assert.deepEqual(cards.map((card) => card.order), [8, 9, 10, 11]);
  const [first] = cards;
  assert.equal(first.id, '他八點就起床了。|pattern');
  assert.equal(first.simplified, '他八点就起床了。');
  assert.equal(first.learnedAt, first.addedAt);
  assert.ok(isPatternCard(first));
  assert.deepEqual(undeclaredFields(first), []);
  assert.equal(newPatternCards(jiuCai, cards, 'chinese', NOW).length, 0);
  assert.equal(newPatternCards(jiuCai, cards.slice(1), 'chinese', NOW).length, 1);
  assert.equal(questionFor(patterns, first).answer, '就');
  // Its text corrected since: no question, so it is asked as a sentence.
  assert.equal(questionFor(patterns, { ...first, traditional: '別的' }), null);
});

test("a pattern's card is asked one way only, whatever the settings for sentences", () => {
  const [card] = newPatternCards(jiuCai, [], 'chinese', NOW);
  const settings = { script: 'traditional', enabledTypes: [], sentenceReading: false, sentenceWriting: 'word', otherScript: 'off' };
  const catalog = createCardCatalog({ getSettings: () => settings, loadToneTable: async () => null });
  const kinds = (word) => CARD_TYPES.filter((type) => catalog.hasCardType(word, type));
  assert.deepEqual(kinds(card), ['meaning']);
  assert.deepEqual(kinds({ ...card, suspended: ['meaning'] }), []);
  assert.deepEqual(cardsOfWord(card, [], [], 'traditional').map((row) => row.type), ['meaning']);
});

test('a round of practice brings a card missed back until it is right', () => {
  const round = createPatternRound(jiuCai.practice.cards.slice(0, 2));
  round.next(); // not answered yet: stays
  assert.equal(round.card().answer, '就');
  assert.equal(round.answer('才'), false);
  assert.equal(round.answer('就'), false, 'only the first answer counts');
  round.next();
  assert.equal(round.answer('才'), true);
  round.next();
  assert.equal(round.card().answer, '就', 'the one missed again');
  round.answer('就');
  round.next();
  assert.equal(round.card(), null);
  assert.equal(round.rightFirst(), 1);
});
