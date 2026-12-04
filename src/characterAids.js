// What the app knows about how characters are built and remembered, loaded
// once and shared: Make Me a Hanzi's parts and their roles (characters.js),
// and the "How to remember it" tips (characterTips.js). The word's page
// shows both (wordPage.js); tracing a leech's missed character shows one of
// them (leechHelp.js).
//
// Both are files of the app's own, fetched when first wanted (the
// dictionary is 2.5 MB) and saved offline with the rest (offline.md).

import { parseCharacters } from './characters.js';
import { parseTips } from './characterTips.js';
import { parseWordTips } from './wordTips.js';
// "?url" makes Vite hand us each file's address instead of its contents.
import charactersUrl from '../data/makemeahanzi/dictionary.txt?url';

const TIP_URLS = import.meta.glob('../data/character-tips/*.tsv', { query: '?url', import: 'default', eager: true });
const WORD_TIP_URLS = import.meta.glob('../data/word-tips/*.tsv', { query: '?url', import: 'default', eager: true });

let tipsPromise = null;
let wordTipsPromise = null;
let charactersPromise = null;

// The word tips (wordTips.js), as parseWordTips gives them: for a leech of
// the word rather than of a character (leechHelp.js).
export function loadWordTips() {
  wordTipsPromise =
    wordTipsPromise ||
    Promise.all(
      Object.values(WORD_TIP_URLS).map((url) =>
        fetch(url)
          .then((response) => response.text())
          .catch(() => ''),
      ),
    ).then((texts) => parseWordTips(texts.join('\n')));
  return wordTipsPromise;
}

// The tips, as parseTips gives them.
export function loadTips() {
  tipsPromise =
    tipsPromise ||
    Promise.all(
      Object.values(TIP_URLS).map((url) =>
        fetch(url)
          .then((response) => response.text())
          .catch(() => ''),
      ),
    ).then((texts) => parseTips(texts.join('\n')));
  return tipsPromise;
}

// Make Me a Hanzi's characters, as parseCharacters gives them. An empty Map
// if the file can't be had (tried again next time).
export function loadCharacters() {
  charactersPromise =
    charactersPromise ||
    fetch(charactersUrl)
      .then((response) => response.text())
      .then(parseCharacters)
      .catch(() => {
        charactersPromise = null;
        return new Map();
      });
  return charactersPromise;
}
