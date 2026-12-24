// Matching Wiktionary's entries (kaikki.org's extract, one JSON object a
// line) to the app's dictionary by their Mandarin readings, for
// build-measure-words.js and build-parts-of-speech.js.

import { formatPinyin } from '../src/wordList.js';

// Meanings used only outside Mandarin, or only in some places.
export const NOT_MANDARIN = /^(Cantonese|Hakka|Min|Hokkien|Teochew|Wu|Shanghainese|Gan|Xiang|Jin|Puxian|Taishanese|Eastern-Min|Northern-Min|Southern-Min|dialectal|Literary-Chinese|Classical)/;

// "tóufǎ (tou² fa³)" → "tóufǎ", the way formatPinyin writes a reading, so
// the two can be compared. Capitals are kept: Shū is the surname.
function comparable(reading) {
  return reading.replace(/\s*\(.*$/, '').replace(/[\s'’-]/g, '');
}

// The Mandarin readings of an entry: standard Mandarin, not Chengdu, Xi'an
// or Nanjing. `main` has the mainland's and those not marked for a place,
// `taiwan` those marked Taiwan only: 東西 "thing" is dōngxi on the mainland
// and dōngxī in Taiwan, which is CC-CEDICT's reading of 東西 "east and
// west", so a Taiwan reading is used only when no other matches.
function mandarinReadings(entry) {
  const main = new Set();
  const taiwan = new Set();
  for (const sound of entry.sounds ?? []) {
    const tags = sound.tags ?? [];
    if (!sound.zh_pron || !tags.includes('Mandarin') || !tags.includes('Pinyin')) {
      continue;
    }
    if (tags.some((tag) => /Chengdu|Sichuanese|Xi'an|Nanjing|Dungan|phonetic|Erhua/.test(tag))) {
      continue;
    }
    (tags.includes('Taiwan') ? taiwan : main).add(comparable(sound.zh_pron));
  }
  return { main, taiwan };
}

// Which of `known`, the readings the app's dictionary has for the entry's
// word (as in word IDs), the entry is for: { matching: a list, empty if
// none; spoken: the entry's Mandarin readings, a Set }.
export function matchReadings(entry, known) {
  const { main, taiwan } = mandarinReadings(entry);
  // Wiktionary gives 東西 "thing" as dōngxi and dōngxī, both standard, and
  // dōngxī is CC-CEDICT's 東西 "east and west": of several readings of the
  // dictionary's that match, only the one Wiktionary lists first is taken.
  const readIn = (set) => {
    for (const reading of set) {
      const found = known.filter((pinyin) => comparable(formatPinyin(pinyin)) === reading);
      if (found.length > 0) {
        return found;
      }
    }
    return [];
  };
  let matching = readIn(main);
  if (matching.length === 0) {
    matching = readIn(taiwan);
  }
  const spoken = new Set([...main, ...taiwan]);
  // A word with one reading only may still be written a little differently:
  // CC-CEDICT capitalizes 聖經 Sheng4jing1 as a name, and has 檳榔 with a
  // neutral tone where Wiktionary writes bīngláng. Compared without tones or
  // capitals then; 長臉 zhǎng and cháng still differ.
  if (matching.length === 0 && known.length === 1) {
    const plain = (text) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    if ([...spoken].some((reading) => plain(reading) === plain(comparable(formatPinyin(known[0]))))) {
      matching = known;
    }
  }
  return { matching, spoken };
}
