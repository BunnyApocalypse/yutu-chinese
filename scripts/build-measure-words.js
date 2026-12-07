// Builds data/measure-words/measure-words.tsv: the measure words (量詞) used
// with a word, such as 本 and 冊 for 書 "book", from two dictionaries:
//
//   - CC-CEDICT, the app's own dictionary, whose entries end with notes like
//     "CL:本[ben3],冊|册[ce4]" (scripts/build-dictionary.js leaves them out
//     of the meanings);
//   - Wiktionary, read from kaikki.org's extract of it, whose meanings end
//     with "(Classifier: 本 m c; 冊／册 m)". The letters after each say in
//     which Chinese languages it is used: m Mandarin, c Cantonese, mn Min
//     Nan and so on; none means all of them. Only Mandarin ones are kept.
//
// Neither says which measure words Taiwan or the mainland prefers.
//
// Run by hand when either source should be refreshed. Both are downloaded
// once into local/measure-words/ (local/README.md has the commands):
//
//     node scripts/build-measure-words.js
//
// Only words in the app's dictionary (data/cedict/dictionary.tsv) are kept,
// under the reading the dictionary gives them, so that a word's ID
// (<traditional>|<pinyin>) finds its line. A Wiktionary entry is matched to a
// reading by its Mandarin pinyin: 行 háng's measure words are not 行 xíng's.
//
// The result has one word per line, tabs between the columns:
//
//     traditional, pinyin, measure words, sources
//
// The measure words are written as CC-CEDICT writes them, traditional and
// simplified forms with a bar where they differ and the reading in brackets:
// 本[ben3],冊|册[ce4]. Wiktionary's first, in its order (the first meaning's
// first), then any only CC-CEDICT has. A measure word whose reading neither
// source gives has empty brackets. The sources column is "c" (CC-CEDICT),
// "w" (Wiktionary) or "cw" (both).

import fs from 'node:fs';
import zlib from 'node:zlib';
import readline from 'node:readline';

import { tidyPinyin } from '../src/words.js';
import { formatPinyin } from '../src/wordList.js';

const CEDICT = 'local/measure-words/cedict_ts.u8';
const WIKTIONARY = 'local/measure-words/kaikki.org-dictionary-Chinese.jsonl.gz';
const DICTIONARY = 'data/cedict/dictionary.tsv';
const TARGET = 'data/measure-words/measure-words.tsv';

// The app's dictionary: each traditional form's readings, as in word IDs,
// and the reading of a character the dictionary calls a classifier
// ("classifier for strokes"), for measure words no CL note gives a reading.
const readings = new Map();
const classifierReading = new Map();
for (const line of fs.readFileSync(DICTIONARY, 'utf8').split('\n')) {
  if (line === '' || line.startsWith('#')) {
    continue;
  }
  const [traditional, , pinyin, meanings] = line.split('\t');
  if (!readings.has(traditional)) {
    readings.set(traditional, []);
  }
  readings.get(traditional).push(pinyin);
  if (/(^|\/)classifier/.test(meanings) && pinyin === pinyin.toLowerCase() && !classifierReading.has(traditional)) {
    classifierReading.set(traditional, pinyin);
  }
}
// A character with one reading only (捆 kun3) has that one, classifier or not.
for (const [traditional, pinyins] of readings) {
  const common = pinyins.filter((pinyin) => pinyin === pinyin.toLowerCase());
  if (traditional.length === 1 && common.length === 1 && !classifierReading.has(traditional)) {
    classifierReading.set(traditional, common[0]);
  }
}

// A measure word as kept here: { traditional, simplified, pinyin }, pinyin
// '' where not known yet.
function measureWord(traditional, simplified, pinyin = '') {
  return { traditional, simplified: simplified || traditional, pinyin };
}

function written(word) {
  const forms = word.simplified === word.traditional ? word.traditional : `${word.traditional}|${word.simplified}`;
  return `${forms}[${word.pinyin}]`;
}

// ---- CC-CEDICT ----

// word ID → its measure words, and every reading a measure word is given in
// a CL note (measure word → reading → count), to give Wiktionary's theirs.
const fromCedict = new Map();
const readingCounts = new Map();
let date = 'unknown';
const cedictText = fs.readFileSync(CEDICT, 'utf8').replace(/\r/g, '');
for (const line of cedictText.split('\n')) {
  if (line.startsWith('#! date=')) {
    date = line.slice('#! date='.length).trim();
  }
  // 書 书 [shu1] /book/letter/document/CL:本[ben3],冊|册[ce4],部[bu4]/to write/
  const match = line.match(/^(\S+) (\S+) \[([^\]]+)\] \/(.*)\/$/);
  if (!match || !match[4].includes('CL:')) {
    continue;
  }
  const [, traditional, , rawPinyin, definitions] = match;
  const pinyin = tidyPinyin(rawPinyin);
  const found = [];
  for (const note of definitions.split('/').filter((part) => part.startsWith('CL:'))) {
    for (const [, trad, simp, reading] of note.slice(3).matchAll(/([^,|[\]]+)(?:\|([^,|[\]]+))?\[([^\]]+)\]/g)) {
      const tidy = tidyPinyin(reading) ?? '';
      found.push(measureWord(trad, simp, tidy));
      const counts = readingCounts.get(trad) ?? new Map();
      counts.set(tidy, (counts.get(tidy) ?? 0) + 1);
      readingCounts.set(trad, counts);
    }
  }
  if (pinyin !== null && found.length > 0) {
    const id = `${traditional}|${pinyin}`;
    fromCedict.set(id, [...(fromCedict.get(id) ?? []), ...found]);
  }
}

// The reading CC-CEDICT gives a measure word most often in its CL notes
// (只 zhī, not zhǐ), else that of its "classifier for…" entry.
function usualReading(traditional) {
  const counts = readingCounts.get(traditional);
  if (!counts) {
    return classifierReading.get(traditional) ?? '';
  }
  return [...counts].sort((a, b) => b[1] - a[1])[0][0];
}

// ---- Wiktionary ----

// Meanings used only outside Mandarin, or only in some places.
const NOT_MANDARIN = /^(Cantonese|Hakka|Min|Hokkien|Teochew|Wu|Shanghainese|Gan|Xiang|Jin|Puxian|Taishanese|Eastern-Min|Northern-Min|Southern-Min|dialectal|Literary-Chinese|Classical)/;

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

// "本 m c; 冊／册 m; 摞 mn" → the Mandarin ones (no letters means all).
function classifiersIn(gloss) {
  const found = [];
  for (const [, list] of gloss.matchAll(/\(Classifiers?: ([^)]*)\)/g)) {
    for (const part of list.split(';')) {
      const [forms, ...languages] = part.trim().split(/\s+/);
      if (!forms || (languages.length > 0 && !languages.includes('m'))) {
        continue;
      }
      const [trad, simp] = forms.split('／');
      found.push(measureWord(trad, simp, usualReading(trad)));
    }
  }
  return found;
}

const fromWiktionary = new Map();
let wiktionaryEntries = 0;
let unmatched = 0;
const lines = readline.createInterface({
  input: fs.createReadStream(WIKTIONARY).pipe(zlib.createGunzip()),
  crlfDelay: Infinity,
});
for await (const line of lines) {
  if (!line.includes('Classifier')) {
    continue;
  }
  const entry = JSON.parse(line);
  // The first Mandarin meaning with measure words only: 蘋果's are those of
  // "apple" (個, 顆), not of "Apple phone" (部, 臺) further down.
  let found = [];
  for (const sense of entry.senses ?? []) {
    if ((sense.tags ?? []).some((tag) => NOT_MANDARIN.test(tag))) {
      continue;
    }
    found = (sense.glosses ?? []).flatMap(classifiersIn);
    if (found.length > 0) {
      break;
    }
  }
  if (found.length === 0) {
    continue;
  }
  wiktionaryEntries += 1;
  const { main, taiwan } = mandarinReadings(entry);
  const known = readings.get(entry.word) ?? [];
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
  if (matching.length === 0) {
    unmatched += 1;
    if (process.argv.includes('--unmatched')) {
      console.log('unmatched:', entry.word, [...spoken].join(' '), '| dictionary:', (readings.get(entry.word) ?? []).join(' '));
    }
    continue;
  }
  for (const pinyin of matching) {
    const id = `${entry.word}|${pinyin}`;
    fromWiktionary.set(id, [...(fromWiktionary.get(id) ?? []), ...found]);
  }
}

// ---- Together ----

const out = [];
const counts = { c: 0, w: 0, cw: 0 };
let withoutReading = 0;
for (const id of new Set([...fromWiktionary.keys(), ...fromCedict.keys()])) {
  const [traditional, pinyin] = id.split('|');
  if (!(readings.get(traditional) ?? []).includes(pinyin)) {
    continue; // a CC-CEDICT entry newer than the app's dictionary
  }
  const wiktionary = fromWiktionary.get(id) ?? [];
  const cedict = fromCedict.get(id) ?? [];
  const together = [];
  for (const word of [...wiktionary, ...cedict]) {
    const same = together.find((other) => other.traditional === word.traditional);
    if (!same) {
      together.push({ ...word });
    } else if (!same.pinyin) {
      same.pinyin = word.pinyin;
    }
  }
  withoutReading += together.filter((word) => !word.pinyin).length;
  const sources = (cedict.length > 0 ? 'c' : '') + (wiktionary.length > 0 ? 'w' : '');
  counts[sources] += 1;
  out.push({ traditional, pinyin, text: [traditional, pinyin, together.map(written).join(','), sources].join('\t') });
}
// In the dictionary's order of characters, so the file changes little.
out.sort((a, b) => (a.traditional < b.traditional ? -1 : a.traditional > b.traditional ? 1 : a.pinyin < b.pinyin ? -1 : 1));

let kaikkiDate = 'unknown';
try {
  kaikkiDate = fs.readFileSync('local/measure-words/kaikki-date.txt', 'utf8').trim();
} catch {
  // not written down: the header says "unknown"
}
fs.mkdirSync('data/measure-words', { recursive: true });
fs.writeFileSync(
  TARGET,
  `# CC-CEDICT ${date}; Wiktionary via kaikki.org ${kaikkiDate}\n${out.map((line) => line.text).join('\n')}\n`,
);
console.log(
  `Wrote ${TARGET}: ${out.length} words (${counts.cw} from both, ${counts.c} CC-CEDICT only, ${counts.w} Wiktionary only); ` +
    `${wiktionaryEntries} Wiktionary entries with Mandarin measure words, ${unmatched} not matched to a reading in the dictionary; ` +
    `${withoutReading} measure words without a reading.`,
);
