// Characters missed across words (the owner, 2026-12-10, "practice of weak
// characters across words"; draft B of local/drafts/weak-chars/). Plain
// calculation, no page or database.
//
// A character that slips in several words is one thing to mend, not several:
// practicing it alone helps every word it is in. On the owner's backup of
// 2026-12-04, 125 characters were missed in 40% or more of their writing
// reviews in the app, in two words or more; 90 of them in a word that is a
// leech now. The Words tab shows them above its leeches, and a tap
// practices them as writing cards in Review's practice round (review.js),
// nothing saved.
//
// Like the leeches, worked out from the reviews and words, nothing stored.
// Only the reviews made in the app say which character of a word was missed
// (passedPerChar; charResults in leeches.js).

import { charResults, charsOf } from './leeches.js';
import { syllableAt } from './pinyinSyllables.js';
import { proposeMeaning } from './dictionary.js';

// A character missed in this share of its writing reviews or more, with at
// least MIN_REVIEWS of them, in at least MIN_WORDS words, is weak.
export const WEAK_CHAR_SHARE = 0.4;
const MIN_REVIEWS = 3;
const MIN_WORDS = 2;

// The weak characters, the most often missed first: an array of
//   { char, script, missed, of, words }
// where `missed` of `of` writing reviews missed it, and `words` are the
// words it was missed in, as [{ wordId, missed, of }], the most missed
// first.
//
// reviews: whole review records, or the few fields Review keeps
// words:   every word (for which characters each review was about)
// known:   a Set of the characters the learner said they know (the setting
//          knownChars), left out
export function weakCharacters(reviews, words, known = null) {
  const wordById = new Map(words.map((word) => [word.id, word]));
  const results = charResults(reviews, (id) => wordById.get(id));
  const weak = [];
  for (const [key, byCard] of results) {
    // charResults' key is "script|character".
    const [script, char] = key.split('|');
    if (known?.has(char)) {
      continue;
    }
    let missed = 0;
    let of = 0;
    const inWords = [];
    for (const [cardId, result] of byCard) {
      missed += result.missed;
      of += result.of;
      if (result.missed > 0) {
        inWords.push({ wordId: cardId.split('#')[0], ...result });
      }
    }
    if (of >= MIN_REVIEWS && missed / of >= WEAK_CHAR_SHARE && inWords.length >= MIN_WORDS) {
      inWords.sort((a, b) => b.missed - a.missed || b.of - a.of);
      weak.push({ char, script, missed, of, words: inWords });
    }
  }
  return weak.sort((a, b) => b.missed / b.of - a.missed / a.of || b.missed - a.missed || a.char.localeCompare(b.char));
}

// The cue under a weak character's meaning while it is practiced: its words
// with the character left out, "什～ · 怎～" (the dictionaries' way of
// writing the word looked up). At most `limit` words.
export function cueFor(weak, words, limit = 3) {
  const wordById = new Map(words.map((word) => [word.id, word]));
  return weak.words
    .map(({ wordId }) => charsOf(wordById.get(wordId), weak.script))
    .filter((chars) => chars.length > 1)
    .slice(0, limit)
    .map((chars) => chars.map((char) => (char === weak.char ? '～' : char)).join(''))
    .join(' · ');
}

// The reading a weak character has in the word it is missed most in
// ("xue2"), or null where the word's syllables don't match its characters.
// Lowercase unless `keepCase`.
export function readingIn(weak, words, { keepCase = false } = {}) {
  const wordById = new Map(words.map((word) => [word.id, word]));
  for (const { wordId } of weak.words) {
    const word = wordById.get(wordId);
    const chars = charsOf(word, weak.script);
    const index = chars.indexOf(weak.char);
    const syllable = index >= 0 ? syllableAt(word.pinyin, chars, index) : null;
    if (syllable) {
      return keepCase ? syllable : syllable.toLowerCase();
    }
  }
  return null;
}

// The word a weak character is practiced as: the learner's own word of that
// one character if there is one (not a sentence or radical), else one made
// from its dictionary entry for the reading it has in their words (the
// first entry if none has that reading), or null with no entry. A word made
// up is never saved: practice saves nothing.
//
// entries: the dictionary's entries for the character (lookUp in
//          dictionary.js), [{ traditional, simplified, pinyin, meanings }]
// settings: for a word of the learner's to come in the script that is weak
export function practiceWordFor(weak, words, entries, settings) {
  const own = words.find(
    (word) =>
      word[weak.script] === weak.char && !word.id.endsWith('|sentence') && !word.id.endsWith('|radical'),
  );
  // A learner of both scripts can have a word written in the other script
  // ("Cards in"): practiced in the script that is weak.
  const inScript = (word) => (settings.bothScripts ? { ...word, cardScript: weak.script } : word);
  if (own) {
    return inScript(own);
  }
  // The reading as in the word (a name's capital kept: 學 xue2 is not the
  // surname Xue2), else the same letters in either case, else the first.
  const reading = readingIn(weak, words, { keepCase: true });
  const plain = (pinyin) => pinyin.replace(/\s+/g, '');
  const entry =
    entries.find((candidate) => plain(candidate.pinyin) === reading) ||
    entries.find((candidate) => plain(candidate.pinyin).toLowerCase() === reading?.toLowerCase()) ||
    entries[0];
  if (!entry) {
    return null;
  }
  return inScript({
    id: `${entry.traditional}|${entry.pinyin}`,
    traditional: entry.traditional,
    simplified: entry.simplified,
    pinyin: entry.pinyin,
    definition: proposeMeaning(entry.meanings),
    order: 0,
    decks: [],
  });
}
