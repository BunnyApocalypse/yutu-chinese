// Tests for grammar patterns: src/grammar.js, and the texts in
// data/grammar/patterns.json.
//
// Run with: npm test

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import {
  START_EXAMPLES,
  START_LEVELS,
  createPatternRound,
  deckForPattern,
  glossesFor,
  inScript,
  isBelowStart,
  isPatternCard,
  isRightOrder,
  knownFrom,
  levelIn,
  levelOfDeck,
  levelReached,
  levelsFor,
  markedPieces,
  missedLately,
  mixedPieces,
  newPatternWord,
  nextPattern,
  patternsByLevel,
  patternsForWords,
  plain,
  sentenceToAsk,
  sentencesToTry,
  startFrom,
  suggestedStart,
} from '../src/grammar.js';
import { createCardCatalog } from '../src/cardCatalog.js';
import { cardsOfWord } from '../src/cardManager.js';
import { CARD_TYPES } from '../src/session.js';
import { undeclaredFields } from '../src/wordRecord.js';

const patterns = JSON.parse(fs.readFileSync('data/grammar/patterns.json', 'utf8'));
const byId = (id) => patterns.find((pattern) => pattern.id === id);
const NOW = 1_800_000_000_000;

test('the patterns are complete, in both scripts', () => {
  const dictionary = new Set(
    fs.readFileSync('data/cedict/dictionary.tsv', 'utf8').split('\n').map((line) => line.split('\t')).map(([traditional, , pinyin]) => `${traditional}|${pinyin}`),
  );
  assert.equal(new Set(patterns.map((pattern) => pattern.id)).size, patterns.length);
  for (const pattern of patterns) {
    assert.ok(pattern.meaning && pattern.hsk, pattern.id);
    assert.doesNotMatch(pattern.meaning, /\p{Script=Han}/u, `${pattern.id}: a meaning is shown as English`);
    for (const id of pattern.words) {
      assert.ok(dictionary.has(id), `${id} is not in the dictionary`);
    }
    for (const other of pattern.seeAlso.filter((each) => each.pattern)) {
      assert.ok(patterns.some((each) => each.id === other.pattern) && other.pattern !== pattern.id, `${pattern.id} points to ${other.pattern}`);
    }
    const items = pattern.parts.flatMap((part) => part.items);
    const examples = items.flatMap((item) => (item.example ? [item.example] : []));
    const texts = [pattern.title, ...pattern.formulas.flat(), pattern.short, pattern.later, ...pattern.parts.map((part) => part.heading), ...items.flatMap((item) => [item.text, item.word, item.when, item.wrong, item.right]), ...examples, ...pattern.seeAlso.filter((other) => !other.pattern), ...pattern.seeAlso.map((other) => other.why), ...pattern.cards, ...pattern.cards.map((card) => card.rule)].filter(Boolean);
    for (const text of texts.filter((each) => typeof each !== 'string')) {
      assert.ok(text.traditional && text.simplified, pattern.id);
      assert.equal(Array.from(text.traditional).length, Array.from(text.simplified).length, text.traditional);
    }
    assert.ok(examples.length > 0 && pattern.cards.length >= 6, pattern.id);
    for (const sentence of [...examples, ...pattern.cards]) {
      assert.ok(sentence.pinyin && sentence.english && /^(AI|TBCL \d+|Tatoeba \d+ .+)$/.test(sentence.source), sentence.traditional);
      for (const gloss of sentence.glosses ?? []) {
        assert.ok(plain(sentence.traditional).includes(gloss.traditional) && gloss.pinyin && gloss.meaning, sentence.traditional);
      }
    }
  }
});

test('every practice sentence can be answered, its own answer being right', () => {
  for (const card of patterns.flatMap((pattern) => pattern.cards)) {
    for (const script of ['traditional', 'simplified']) {
      const bare = (text) => text.replace(/[\p{P}＿_]/gu, '');
      if (card.kind === 'build') {
        assert.ok(isRightOrder(card, script, card.pieces[script]), card.traditional);
        assert.equal(bare(card.pieces[script].join('')), bare(plain(card[script])));
        assert.equal(mixedPieces(card, script).length, card.pieces[script].length - (card.firstGiven ? 1 : 0) + (card.extra ? 1 : 0));
        if (card.extra) {
          assert.ok(!isRightOrder(card, script, [...card.pieces[script], card.extra[script]]));
        }
        for (const order of card.also ?? []) {
          assert.deepEqual([...order].sort((a, b) => a - b), card.pieces[script].map((piece, index) => index), card.traditional);
        }
      } else {
        assert.equal(bare(card.gapped[script].replace('__', card.answer[script])), bare(plain(card[script])));
        assert.ok(card.others.length > 0 && card.others.every((other) => other[script] !== card.answer[script]));
      }
    }
  }
});

test('a sentence is cut at its marked words', () => {
  assert.deepEqual(markedPieces('他八點*才*起床。'), [
    { text: '他八點', key: false },
    { text: '才', key: true },
    { text: '起床。', key: false },
  ]);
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
    assert.deepEqual(groups.map((group) => group.level), by === 'hsk' ? [1, 2, 3, 4, 5, 6, 7] : [1, 2, 3, 4, 5, 6, null]);
  }
});

test('the uses of a word come at their own levels, the first use first', () => {
  const uses = (id) => patternsForWords(patterns, [id]).map((pattern) => [pattern.id, pattern.hsk]);
  assert.deepEqual(uses('了|le5').slice(0, 2), [['le-done', 1], ['le-change', 1]]);
  assert.deepEqual(uses('會|hui4'), [['hui-neng', 1], ['hui-will', 2]]);
  assert.deepEqual(uses('還|hai2'), [['dou-ye-hai', 1], ['hai-still', 2], ['bi-more', 3]]);
});

const DAY = 24 * 60 * 60 * 1000;
const learnedWord = (traditional, more = {}) => ({ id: `${traditional}|x`, traditional, simplified: traditional, pinyin: 'x', order: 0, addedAt: 1, learnedAt: NOW - 5 * DAY, ...more });
const learnedPattern = (id, learnedAt = NOW - 5 * DAY) => ({ ...newPatternWord(byId(id), [], null, learnedAt - 1), learnedAt });
const next = (words, cards = new Map(), deckWords = words) => nextPattern(patterns, { allWords: words, words: deckWords, cards, now: NOW })?.id ?? null;
// Every character of a pattern's sentences known, one word each, but the
// pattern's own words whole.
const wordsFor = (id, more) => [...new Set([...byId(id).words.map((word) => word.split('|')[0]), ...Array.from(byId(id).cards.map((card) => card.traditional).join('')).filter((character) => /\p{Script=Han}/u.test(character))])].map((text) => learnedWord(text, more));

test("a pattern's card is one sentence more, queued last, learned in Learn", () => {
  const word = newPatternWord(byId('ba'), [{ order: 7 }], 'chinese', NOW);
  assert.equal(word.id, `${byId('ba').title.traditional}|pattern`);
  assert.equal(word.order, 8);
  assert.equal(word.learnedAt, undefined);
  assert.ok(isPatternCard(word));
  assert.deepEqual(undeclaredFields(word), []);
  assert.equal(new Set(patterns.map((pattern) => pattern.title.traditional)).size, patterns.length, 'two patterns would share an ID');
});

test("a pattern's card is asked one way only, until grammar is taken out of Review", () => {
  const card = learnedPattern('ba');
  const settings = { script: 'traditional', enabledTypes: [], sentenceReading: false, sentenceWriting: 'word', otherScript: 'off', grammarInLearn: true, grammarCards: true };
  const catalog = createCardCatalog({ getSettings: () => settings, loadToneTable: async () => null });
  const kinds = (word) => CARD_TYPES.filter((type) => catalog.hasCardType(word, type));
  assert.deepEqual(kinds(card), ['meaning']);
  assert.deepEqual(kinds({ ...card, suspended: ['meaning'] }), []);
  assert.deepEqual(cardsOfWord(card, [], [], 'traditional').map((row) => row.type), ['meaning']);
  settings.grammarInLearn = false;
  assert.deepEqual(kinds(card), ['meaning'], 'off in Learn alone keeps them');
  settings.grammarCards = false;
  assert.deepEqual(kinds(card), []);
  settings.grammarInLearn = true;
  assert.deepEqual(kinds(card), ['meaning']);
});

test('the levels of the ready-made decks', () => {
  assert.deepEqual(levelOfDeck('hsk-2025/2'), { by: 'hsk', level: 2 });
  assert.deepEqual(levelOfDeck('tocfl/Novice 2/03'), { by: 'tbcl', level: 2 });
  assert.deepEqual(levelOfDeck('hsk-2025/7-9'), { by: 'hsk', level: 7 });
  assert.deepEqual(levelOfDeck('tocfl/4'), { by: 'tbcl', level: 5 });
  assert.equal(levelOfDeck('tocfl'), null);
  assert.equal(levelOfDeck('chinese'), null);
  const words = [learnedWord('書', { decks: ['hsk-2025/1'] }), learnedWord('比', { decks: ['hsk-2025/2'], learnedAt: undefined })];
  assert.deepEqual(levelReached(words, new Map()), { by: 'hsk', level: 1 }, 'only waiting: not reached yet');
  assert.equal(levelReached([learnedWord('書', { decks: ['chinese'] })], new Map()), null);
});

test('a pattern comes up once its word is learned and its sentences can be read', () => {
  assert.equal(next([]), null);
  assert.equal(next([learnedWord('把')]), null, 'its word alone is not enough');
  // Without a level's deck, the first that fits, the easiest first.
  const words = wordsFor('ba');
  const first = byId(next(words));
  assert.ok(first && first.hsk <= byId('ba').hsk);
  // In a level's deck, only up to the level reached, however much is known.
  const inDeck = patterns.flatMap((pattern) => wordsFor(pattern.id, { decks: ['hsk-2025/1'] }));
  const seen = [];
  let known = inDeck;
  for (let id = next(known); id; id = next(known, new Map(), inDeck)) {
    seen.push(id);
    known = [...known, learnedPattern(id)];
  }
  assert.ok(seen.length > 0 && seen.every((id) => byId(id).hsk === 1), seen.join(' '));
});

test('one new pattern a day, and one use of a word at a time', () => {
  const words = [...wordsFor('le-done'), ...wordsFor('le-change')].filter((word, index, all) => all.findIndex((each) => each.id === word.id) === index);
  const others = patterns.filter((pattern) => !pattern.words.includes('了|le5')).map((pattern) => learnedPattern(pattern.id));
  assert.equal(next([...words, ...others]), 'le-done');
  assert.equal(next([...words, ...others.slice(1), learnedPattern(others[0].pattern, NOW)]), null, 'one was learned today');
  const done = learnedPattern('le-done');
  assert.equal(next([...words, ...others, done]), null, 'the first use not remembered yet');
  const card = (state) => new Map([[`${done.id}#meaning`, { fsrsState: { state } }]]);
  assert.equal(next([...words, ...others, done], card(1)), null);
  assert.equal(next([...words, ...others, done], card(2)), 'le-change');
});

test('the levels grammar can begin at are those of the patterns, each with examples', () => {
  for (const by of ['hsk', 'tbcl']) {
    for (const level of [1, ...START_LEVELS]) {
      assert.ok(START_EXAMPLES[by][level].length === 3 && START_EXAMPLES[by][level].every((id) => byId(id)[by] === level), `${by} ${level}`);
    }
  }
  assert.equal(startFrom('start'), null);
  assert.deepEqual(startFrom('tbcl 3'), { by: 'tbcl', level: 3 });
});

test('no pattern below the level where grammar begins comes up', () => {
  const words = patterns.flatMap((pattern) => wordsFor(pattern.id, { decks: ['hsk-2025/1'] }));
  const comeUp = (from) => {
    const seen = [];
    for (let known = words; ; known = [...known, learnedPattern(seen.at(-1).id)]) {
      const pattern = nextPattern(patterns, { allWords: known, words, cards: new Map(), now: NOW, from });
      if (!pattern) {
        return seen;
      }
      seen.push(pattern);
    }
  };
  const fromThree = comeUp('tbcl 3');
  // Up to the level chosen, though the deck is of HSK 1.
  assert.ok(fromThree.some((pattern) => pattern.id === 'ba'), fromThree.map((pattern) => pattern.id).join(' '));
  assert.ok(fromThree.every((pattern) => !isBelowStart(pattern, 'tbcl 3') && levelIn(pattern, 'tbcl') === 3));
  assert.ok(comeUp('hsk 2').every((pattern) => pattern.hsk === 2));
  assert.ok(comeUp('start').every((pattern) => pattern.hsk === 1));
});

test('the level suggested goes by how many words are learned', () => {
  const wordsUpTo = (level) => patterns.filter((pattern) => pattern.hsk <= level).flatMap((pattern) => wordsFor(pattern.id)).filter((word, index, all) => all.findIndex((each) => each.id === word.id) === index);
  const suggested = (count, by, more = {}, words = wordsUpTo(3)) => {
    const others = Array.from({ length: count - words.length }, (_, index) => learnedWord(`w${index}`, more));
    const allWords = [...words, ...others];
    return suggestedStart(patterns, by, { allWords, words: allWords, cards: new Map(), now: NOW });
  };
  const few = wordsUpTo(1);
  assert.ok(few.length < 450 && few.length > 100, String(few.length));
  assert.equal(suggested(few.length, 'tbcl', {}, few), 'start');
  assert.equal(suggested(500, 'tbcl'), 'tbcl 2');
  assert.equal(suggested(900, 'tbcl'), 'tbcl 3');
  assert.equal(suggested(900, 'hsk'), 'hsk 2');
  assert.equal(suggested(1000, 'hsk'), 'hsk 3');
  assert.equal(suggested(2000, 'hsk', {}, wordsUpTo(5)), 'hsk 4');
  assert.equal(suggested(3600, 'hsk', {}, wordsUpTo(5)), 'hsk 5');
  assert.equal(suggested(3600, 'tbcl', {}, wordsUpTo(5)), 'tbcl 5');
  assert.equal(suggested(1000, 'hsk', { learnedAt: undefined }), 'start', 'words only waiting');
  assert.equal(suggested(1000, 'hsk', { kind: 'sentence' }), 'start', 'sentences are not words');
});

test('the deck a pattern goes into', () => {
  const words = [learnedWord('書', { decks: ['tocfl/Novice 1/03'] }), learnedWord('比', { decks: ['mine'], learnedAt: 5 })];
  assert.equal(deckForPattern(words, 'mine'), 'mine');
  assert.equal(deckForPattern(words, ''), 'tocfl/Novice 1');
  assert.equal(deckForPattern([], ''), null);
});

test('a word is explained until it is learned', () => {
  const sentence = patterns.flatMap((pattern) => pattern.cards).find((card) => card.glosses?.length === 1);
  const [gloss] = sentence.glosses;
  assert.equal(glossesFor(sentence, knownFrom([], new Map())).length, 1);
  assert.equal(glossesFor(sentence, knownFrom([learnedWord(gloss.traditional)], new Map())).length, 0);
});

test('Review asks a sentence not asked yet, else the one asked longest ago', () => {
  const pattern = byId('ba');
  const known = knownFrom([], new Map());
  const reviews = [];
  for (let count = 0; count < pattern.cards.length; count += 1) {
    const asked = plain(sentenceToAsk(pattern, reviews, known).traditional);
    assert.ok(!reviews.some((review) => review.asked === asked));
    reviews.push({ asked, time: NOW + count, grade: 3 });
  }
  assert.equal(plain(sentenceToAsk(pattern, reviews, known).traditional), reviews[0].asked);
  const tried = sentencesToTry(pattern, known);
  assert.equal(new Set(tried).size, 3);
});

test('the page is offered after two misses before this one', () => {
  const graded = (...grades) => grades.map((grade, index) => ({ grade, time: index }));
  assert.equal(missedLately(graded(3, 1, 1), 1), true);
  assert.equal(missedLately(graded(1, 3), 1), false);
  assert.equal(missedLately(graded(1), 1), false);
});

test('another right order is right, one piece too many is wrong', () => {
  const card = { pieces: { traditional: ['我', '昨天', '買了', '書'] }, also: [[1, 0, 2, 3]] };
  assert.ok(isRightOrder(card, 'traditional', ['昨天', '我', '買了', '書']));
  assert.ok(!isRightOrder(card, 'traditional', ['我', '買了', '書', '昨天']));
  assert.ok(!isRightOrder(card, 'traditional', ['我', '昨天', '買了']));
  // Pieces never come up already in order.
  const texts = mixedPieces(card, 'traditional', () => 0).map((piece) => piece.text);
  assert.notDeepEqual(texts, card.pieces.traditional);
  assert.equal(inScript('plain', 'simplified'), 'plain');
});

test('a round of practice brings a sentence missed back until it is right', () => {
  const [one, two] = byId('ba').cards;
  const round = createPatternRound([one, two]);
  round.next(); // not answered yet: stays
  assert.equal(round.card(), one);
  round.answered(false);
  round.answered(true); // only the first answer counts
  round.next();
  round.answered(true);
  round.next();
  assert.equal(round.card(), one, 'the one missed again');
  round.answered(true);
  round.next();
  assert.equal(round.card(), null);
  assert.equal(round.rightFirst(), 1);
});

test('one pattern a day, unless the learner asks for more', () => {
  const words = [...wordsFor('ba'), learnedPattern('jiu-cai', NOW - 1000)];
  assert.equal(next(words), null);
  const more = nextPattern(patterns, { allWords: words, words, cards: new Map(), now: NOW, oneADay: false });
  assert.ok(more && more.id !== 'jiu-cai');
});
