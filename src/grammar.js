// Grammar patterns: plain calculation, no page (docs/grammar.md). The pages'
// content is data/grammar/patterns.json; grammarText.js draws it.

import { isLearned, allCardIds, startOfStudyDay } from './session.js';
import { isSentence } from './sentences.js';
import { isRadical } from './radicals.js';

// The patterns that a word's page links to.
// ids:  the IDs of the word shown, or of the dictionary's entries for it
// word: its record if it is one of the learner's; a pattern's card links to
//       its pattern
export function patternsForWords(patterns, ids, word = null) {
  return patterns.filter((pattern) => pattern.id === word?.pattern || pattern.words.some((id) => ids.includes(id)));
}

// Which levels the list is sorted by: as chosen there, else Taiwan's for
// someone learning traditional characters, and HSK's for others.
export function levelsFor(settings) {
  return settings.grammarLevels || (settings.script === 'traditional' ? 'tbcl' : 'hsk');
}

// The patterns by level: [{ level, patterns }], the lowest first, those that
// the TBCL list doesn't have (level null) last. by: 'hsk' or 'tbcl'
export function patternsByLevel(patterns, by) {
  const levels = [...new Set(patterns.map((pattern) => pattern[by] ?? null))].sort((a, b) => (a ?? Infinity) - (b ?? Infinity));
  return levels.map((level) => ({ level, patterns: patterns.filter((pattern) => (pattern[by] ?? null) === level) }));
}

// An example sentence cut at its asterisks, which stand around the pattern's
// own words: "他八點*才*起床。" → a list of { text, key }, key true for those.
export function markedPieces(sentence) {
  return sentence
    .split('*')
    .map((text, index) => ({ text, key: index % 2 === 1 }))
    .filter((piece) => piece.text !== '');
}

export const plain = (sentence) => sentence.replaceAll('*', '');

// A text of a page: English without Chinese in it is kept once, else it is
// there for both scripts.
export const inScript = (text, script) => (typeof text === 'string' ? text : text[script]);

// ---- A pattern's card in Review ----
//
// One card for each pattern, with another of its sentences every time
// (sentenceToAsk). It is kept as a sentence (sentences.js) with one field
// more, `pattern` (the pattern's ID), so that decks, scheduling, removing,
// syncing and combining treat it as any sentence. Its ID ends in "|pattern",
// and its only card is the one of kind 'meaning': right is Good, wrong is
// Again. A version of the app that does not know the field asks it as a plain
// sentence (its title and what it means), on the same card and schedule.

export const isPatternCard = (word) => word.pattern !== undefined;

export const patternCardId = (pattern) => `${pattern.title.traditional}|pattern`;

// The record for a pattern, before it is learned; queued after every word
// there is. addedAt: when its lesson began, so that it counts as learned in
// Learn (learnedWhenAdded in sentences.js). deckId: null for none
export function newPatternWord(pattern, words, deckId, now) {
  return {
    id: patternCardId(pattern),
    kind: 'sentence',
    pattern: pattern.id,
    traditional: pattern.title.traditional,
    simplified: pattern.title.simplified,
    pinyin: '',
    definition: pattern.meaning,
    order: words.reduce((highest, word) => Math.max(highest, word.order), -1) + 1,
    addedAt: now,
    decks: deckId ? [deckId] : [],
  };
}

// ---- What the learner knows ----

const chineseOf = (text) => Array.from(text).filter((character) => /\p{Script=Han}/u.test(character));

// { words, characters }: Sets of what the learner has learned, in
// traditional characters. cards: a Map from card ID to card
export function knownFrom(words, cards) {
  const known = { words: new Set(), characters: new Set() };
  for (const word of words) {
    if (isPatternCard(word) || !isLearned(word, allCardIds(word).map((id) => cards.get(id)).filter(Boolean))) {
      continue;
    }
    known.words.add(word.traditional);
    chineseOf(word.traditional).forEach((character) => known.characters.add(character));
  }
  return known;
}

// How many characters of a sentence are new to the learner.
export function newCharacters(sentence, known) {
  return new Set(chineseOf(sentence.traditional).filter((character) => !known.characters.has(character))).size;
}

// The words of a sentence to explain under it: those harder than its page
// that the learner has not learned.
export const glossesFor = (sentence, known) => (sentence.glosses ?? []).filter((gloss) => !known.words.has(gloss.traditional));

// ---- Which pattern comes up in Learn ----

// Where the ready-made decks stand in the patterns' levels: TOCFL's in
// Taiwan's (TBCL), about, from the chart of its committee (grammarPage.js).
const TOCFL_IN_TBCL = { 'Novice 1': 1, 'Novice 2': 2, 1: 3, 2: 4, 3: 4, 4: 5, 5: 6 };

// The level of a ready-made deck or of a group inside one ("hsk-2025/2",
// "tocfl/Novice 1/03"), as { by: 'hsk' or 'tbcl', level }, or null.
export function levelOfDeck(deckId) {
  const [list, level] = deckId.split('/');
  if (level === undefined) {
    return null;
  }
  if (list.startsWith('hsk-')) {
    return { by: 'hsk', level: parseInt(level, 10) };
  }
  return list === 'tocfl' && level in TOCFL_IN_TBCL ? { by: 'tbcl', level: TOCFL_IN_TBCL[level] } : null;
}

// The level the learner has reached in the HSK or TOCFL decks they learn
// from: { by: 'hsk' or 'tbcl', level }, or null if they learn from none.
//
// words: the words Learn works with (those of the deck studied)
export function levelReached(words, cards) {
  const reached = { hsk: 0, tbcl: 0 };
  let last = { by: null, at: 0 };
  for (const word of words) {
    if (isPatternCard(word) || !isLearned(word, allCardIds(word).map((id) => cards.get(id)).filter(Boolean))) {
      continue;
    }
    for (const deckId of word.decks ?? []) {
      const deckLevel = levelOfDeck(deckId);
      if (!deckLevel) {
        continue;
      }
      const { by, level } = deckLevel;
      reached[by] = Math.max(reached[by], level);
      // In decks of both, the one learned from last.
      if ((word.learnedAt ?? 0) >= last.at) {
        last = { by, at: word.learnedAt ?? 0 };
      }
    }
  }
  return last.by ? { by: last.by, level: reached[last.by] } : null;
}

// How many sentences of a pattern have to be readable before it comes up,
// and how many new characters each may have: fewer for someone whose own
// decks don't follow a level (tried on the lists' order, 2026-12-29).
const READABLE_SENTENCES = 4;
const NEW_CHARACTERS = { level: 2, own: 1 };

// ---- Where grammar begins ----
//
// For a learner past the basics: a level below which Learn brings up no page
// (the setting grammarFrom: 'start', the beginning, or a level such as
// 'tbcl 3'). The owner, from pictures, 2026-12-30.

// The levels it can begin at, above the first, in both lists of levels, and
// the pages named as examples of each. Not above 5: there are few pages there.
export const START_LEVELS = [2, 3, 4, 5];
export const START_EXAMPLES = {
  hsk: {
    1: ['shi-hen', 'zai-you-shi', 'de-whose'],
    2: ['guo', 'bi', 'yinwei'],
    3: ['ba', 'bei', 'jiu-cai'],
    4: ['lian-dou', 'buguan', 'jiran'],
    5: ['yidan', 'suizhe', 'zicong'],
  },
  tbcl: {
    1: ['shi-hen', 'zai-you-shi', 'de-whose'],
    2: ['tai-le', 'bi', 'yinwei'],
    3: ['ba', 'kuaiyao', 'bi-more'],
    4: ['jishi', 'jiran', 'chayidian'],
    5: ['yidan', 'suizhe', 'daodi'],
  },
};

// How many words a learner knows who has gone through that level: about the
// words of the HSK 3.0 list and, for Taiwan's levels, of the TOCFL list.
const WORDS_THROUGH = { hsk: { 2: 500, 3: 1000, 4: 2000, 5: 3600 }, tbcl: { 2: 450, 3: 850, 4: 2400, 5: 3500 } };

// 'tbcl 3' → { by: 'tbcl', level: 3 }; null for the beginning.
export function startFrom(value) {
  const [by, level] = value.split(' ');
  return level ? { by, level: Number(level) } : null;
}

// A pattern's level in one of the lists. Those that Taiwan's doesn't have go
// by their HSK level.
export const levelIn = (pattern, by) => pattern[by] ?? pattern.hsk;

// Whether a pattern is of a level below where grammar begins.
export function isBelowStart(pattern, value) {
  const from = startFrom(value);
  return from !== null && levelIn(pattern, from.by) < from.level;
}

// Where to suggest that grammar begins: the highest level whose words the
// learner has about all learned already, and that has a page for them now.
// by: 'hsk' or 'tbcl'; what: as for nextPattern
export function suggestedStart(patterns, by, what) {
  const { allWords, cards } = what;
  const count = allWords.filter(
    (word) => !isSentence(word) && !isRadical(word) && isLearned(word, allCardIds(word).map((id) => cards.get(id)).filter(Boolean)),
  ).length;
  const fits = (level) => count >= WORDS_THROUGH[by][level] && nextPattern(patterns, { ...what, from: `${by} ${level}`, oneADay: false }) !== null;
  const level = START_LEVELS.findLast(fits);
  return level ? `${by} ${level}` : 'start';
}

// The pattern to teach next in Learn, or null: at most one a day; only one
// whose own words are learned, whose sentences can mostly be read, and, in
// an HSK or TOCFL deck, of a level reached. A word's uses come one after the
// other, in the order of the file: the next once the one before is
// remembered (its card has left the first, short steps).
//
// allWords: every word there is; words: those of the deck studied
// oneADay: false for the learner who asks for more (grammarChoice.js)
// from: where grammar begins (the setting grammarFrom). That level itself
//       comes up whatever the level of the deck: the learner chose it.
export function nextPattern(patterns, { allWords, words, cards, now, oneADay = true, from = 'start' }) {
  const dayStart = startOfStudyDay(now);
  const met = new Map(allWords.filter(isPatternCard).map((word) => [word.pattern, word]));
  if (oneADay && [...met.values()].some((word) => word.learnedAt >= dayStart)) {
    return null;
  }
  const known = knownFrom(allWords, cards);
  const reached = levelReached(words, cards);
  const remembered = (pattern) => {
    const word = met.get(pattern.id);
    // (2 is ts-fsrs's "Review", as in scheduler.js.)
    return Boolean(word) && cards.get(`${word.id}#meaning`)?.fsrsState.state === 2;
  };
  const start = startFrom(from);
  const tooHard = (pattern) =>
    reached !== null && levelIn(pattern, reached.by) > reached.level && !(start && levelIn(pattern, start.by) <= start.level);
  const fits = (pattern, index) => {
    if (met.has(pattern.id) || isBelowStart(pattern, from) || tooHard(pattern)) {
      return false;
    }
    const own = pattern.words.map((id) => id.split('|')[0]);
    const knows = (word) => known.words.has(word) || chineseOf(word).every((character) => known.characters.has(character));
    // Of a page on several words (嗎, 什麼, 誰 …), two are enough.
    if (own.filter(knows).length < Math.min(2, own.length)) {
      return false;
    }
    const allowed = NEW_CHARACTERS[reached ? 'level' : 'own'];
    if (pattern.cards.filter((card) => newCharacters(card, known) <= allowed).length < READABLE_SENTENCES) {
      return false;
    }
    // Uses of the same word met before this one. (Those not met yet are of a
    // level not reached, or can't be read: they don't hold it up.)
    return patterns
      .slice(0, index)
      .filter((earlier) => met.has(earlier.id) && earlier.words.some((id) => pattern.words.includes(id)))
      .every(remembered);
  };
  const level = (pattern) => levelIn(pattern, reached?.by ?? 'hsk');
  return patterns.filter(fits).sort((a, b) => level(a) - level(b))[0] ?? null;
}

// The deck a pattern goes into: the one studied, else that of the word learned
// last (its level, where that is a group inside one), else none.
export function deckForPattern(words, studyDeck) {
  if (studyDeck) {
    return studyDeck;
  }
  const last = words.reduce((latest, word) => (word.decks?.length > 0 && (word.learnedAt ?? 0) >= (latest?.learnedAt ?? 0) ? word : latest), null);
  return last ? last.decks[0].split('/').slice(0, 2).join('/') : null;
}

// ---- Which sentence is asked ----

// The sentences for "Try it", those easiest to read first, but
// both kinds of exercise where the pattern has both.
export function sentencesToTry(pattern, known, count = 3) {
  const easiest = [...pattern.cards].sort((a, b) => newCharacters(a, known) - newCharacters(b, known));
  const chosen = easiest.slice(0, count);
  const missing = ['build', 'choose'].find((kind) => !chosen.some((card) => card.kind === kind) && easiest.some((card) => card.kind === kind));
  if (missing) {
    chosen[count - 1] = easiest.find((card) => card.kind === missing);
  }
  return chosen;
}

// The sentence a review asks: one not asked yet, the easiest to read first,
// else the one asked longest ago.
//
// reviews: the pattern's reviews; `asked` is the sentence each one asked
export function sentenceToAsk(pattern, reviews, known) {
  const lastAsked = new Map();
  for (const { asked, time } of reviews) {
    lastAsked.set(asked, Math.max(time, lastAsked.get(asked) ?? 0));
  }
  const when = (card) => lastAsked.get(plain(card.traditional)) ?? 0;
  return [...pattern.cards].sort((a, b) => when(a) - when(b) || newCharacters(a, known) - newCharacters(b, known))[0];
}

// True if the page is worth another look: the last `count` reviews all
// missed (three with the one just answered).
export function missedLately(reviews, again, count = 2) {
  const last = [...reviews].sort((a, b) => a.time - b.time).slice(-count);
  return last.length === count && last.every((review) => review.grade === again);
}

// ---- Checking an answer ----

// The pieces of a sentence to build, mixed up: { text, index }, `index` its
// place in the sentence, -1 for the piece that is not needed. The first is
// left out where it is given (firstGiven). random: as Math.random
export function mixedPieces(card, script, random = Math.random) {
  const pieces = card.pieces[script].map((text, index) => ({ text, index }));
  const left = [...pieces.slice(card.firstGiven ? 1 : 0), ...(card.extra ? [{ text: card.extra[script], index: -1 }] : [])];
  const mixed = [];
  const from = [...left];
  while (from.length > 0) {
    mixed.push(...from.splice(Math.floor(random() * from.length), 1));
  }
  // Never already in order.
  return mixed.length > 1 && mixed.every((piece, index) => piece === left[index]) ? [...mixed.slice(1), mixed[0]] : mixed;
}

// Whether these pieces, as texts in the order put, make the sentence, in any
// of the orders that are right.
export function isRightOrder(card, script, texts) {
  const inOrder = card.pieces[script];
  return [inOrder, ...(card.also ?? []).map((order) => order.map((index) => inOrder[index]))].some(
    (right) => right.length === texts.length && right.every((text, index) => text === texts[index]),
  );
}

// ---- Practice on the pattern's page ----

// One round of a pattern's sentences: each once, in the order given, and one
// answered wrong again at the end until it is right. Nothing is saved.
//
// Returns { card(), answered(right), next(), total, rightFirst() }:
//   card():          the sentence up now, or null when the round is over
//   answered(right): notes the answer; only the first to a sentence counts
//   next():          goes on, once this one is answered
//   rightFirst():    how many were right the first time they came up
export function createPatternRound(cards) {
  const queue = [...cards];
  const missed = new Set();
  let right = null;
  return {
    total: cards.length,
    card: () => queue[0] ?? null,
    answered(isRight) {
      if (right !== null) {
        return;
      }
      right = isRight;
      if (!right) {
        missed.add(queue[0]);
      }
    },
    next() {
      if (right === null) {
        return;
      }
      const card = queue.shift();
      if (!right) {
        queue.push(card);
      }
      right = null;
    },
    rightFirst: () => cards.length - missed.size,
  };
}
