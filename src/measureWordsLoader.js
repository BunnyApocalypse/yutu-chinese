// The measure words of every word (measureWords.js), fetched once when
// first wanted and shared by the word page and the cards. A file of the
// app's own (110 KB), saved offline with the rest (docs/offline.md). Apart
// from measureWords.js so that the tests can read that one in Node, which
// knows nothing of Vite's "?url".

import { readMeasureWords } from './measureWords.js';
// "?url" makes Vite hand us the file's address instead of its contents, so
// it stays a separate file, fetched only when needed.
import measureWordsUrl from '../data/measure-words/measure-words.tsv?url';

let loading = null;

// A promise for the table readMeasureWords gives. An empty table if the file
// can't be had (tried again next time).
export function loadMeasureWords() {
  loading =
    loading ||
    fetch(measureWordsUrl)
      .then((response) => response.text())
      .then(readMeasureWords)
      .catch(() => {
        loading = null;
        return new Map();
      });
  return loading;
}
