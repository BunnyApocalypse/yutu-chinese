// The words a character is used in, for the word page (as Pleco shows them;
// tester 5 asked, the owner chose the layout from pictures, 2026-12-05):
// the learner's own words first, then the words of the HSK 3.0 and TOCFL
// lists, easiest first. Plain calculation, no page code (wordPage.js shows
// them).
//
// No index is built: the two lists are already read when the dictionary is
// (dictionaryLoader.js), and searching them for one character takes a few
// milliseconds (measured 2026-12-06: 2 to 4 ms on a computer, so some 10 to
// 25 ms on the tablet), less than building an index of every character or
// fetching one ready-made.

import { isSentence } from './sentences.js';
import { isRadical } from './radicals.js';

// char:   the character (either script)
// own:    the learner's word records (getWords)
// lists:  { 'hsk-2025': entries, tocfl: entries } (parseReadyList in
//         words.js), each in the list's order, which goes from the easiest
//         level up; either may be []
// script: the script the page is in. Traditional takes TOCFL's order first
//         (Taiwan's list), simplified HSK's; the other list's words follow
//         (the owner, 2026-12-05: one scale for both lists put TOCFL 3
//         祖先 before TOCFL 4 首先)
// except: the forms of the page's own word, left out (先生 on its own page
//         does not list 先生); the character itself is always left out
//
// Returns { own: [word records], listed: [list entries] }. A list word that
// is one of yours (by its characters, whatever its reading) is only in
// `own`; a word in both lists, or twice in one, is listed once.
export function wordsWithCharacter(char, { own, lists, script, except = [] }) {
  const leftOut = new Set([char, ...except].filter(Boolean));
  // The plain test first, on every word: the rest only for the few that pass
  // (2026-12-06: checking more on every one of the owner's thousands of
  // words made it some 40 ms a character at tablet speed).
  const contains = (thing) => (thing.traditional || '').includes(char) || (thing.simplified || '').includes(char);
  const usable = (thing) => contains(thing) && !leftOut.has(thing.traditional) && !leftOut.has(thing.simplified);

  const ownWords = own
    .filter((word) => usable(word) && !isSentence(word) && !isRadical(word))
    // Shorter words first; otherwise as the learner's words come.
    .map((word, index) => ({ word, index }))
    .sort((a, b) => Array.from(a.word.traditional).length - Array.from(b.word.traditional).length || a.index - b.index)
    .map(({ word }) => word);

  const seen = new Set(ownWords.flatMap((word) => [word.traditional, word.simplified]));
  const order = script === 'traditional' ? ['tocfl', 'hsk-2025'] : ['hsk-2025', 'tocfl'];
  const listed = [];
  for (const listId of order) {
    for (const entry of lists[listId] || []) {
      // A line with no reading is a radical, not a word.
      if (!usable(entry) || !entry.pinyin) {
        continue;
      }
      if (seen.has(entry.traditional) || seen.has(entry.simplified)) {
        continue;
      }
      seen.add(entry.traditional);
      seen.add(entry.simplified);
      listed.push(entry);
    }
  }
  return { own: ownWords, listed };
}
