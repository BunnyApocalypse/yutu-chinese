// Builds data/parts-of-speech/parts-of-speech.tsv: whether a word is a noun,
// a verb and so on, from three sources, the first that has the word deciding:
//
//   - the HSK 3.0 list (the POS column of ivankra/hsk30's file);
//   - the TOCFL list (the 詞類 column of the committee's spreadsheet);
//   - Wiktionary, read from kaikki.org's extract of it.
//
// One thing is added to what the deciding source says: a word that has a
// measure word (data/measure-words/measure-words.tsv) is also a noun if any
// of the three calls it one. The HSK list has 支持 as a verb only, but 一個支持
// is said. A measure word alone is not enough: 打一場架 doesn't make 打架 a noun.
//
// Run by hand after the word lists, the dictionary or the measure words are
// rebuilt. The sources
// are read from local/ (local/README.md has the commands to fetch them):
//
//     node scripts/build-parts-of-speech.js
//
// Only words in the app's dictionary (data/cedict/dictionary.tsv) are kept,
// or on its two lists, under the readings they have there, so that a word's
// ID (<traditional>|<pinyin>) finds its line: 花 huā the noun, not 花 Huā the
// surname. The result has one word per line, tabs between the columns:
//
//     traditional, pinyin, parts of speech, source
//
// The parts of speech are letters (KINDS in src/partsOfSpeech.js), the most
// usual first as the sources have them, three at most: "vn" is a verb and a
// noun. The source is "h" (HSK), "t" (TOCFL) or "w" (Wiktionary).

import fs from 'node:fs';
import zlib from 'node:zlib';
import readline from 'node:readline';

import { splitCsvLine } from '../src/words.js';
import { formatPinyin } from '../src/wordList.js';
import { KINDS } from '../src/partsOfSpeech.js';
import { filesInZip, sheetsOf } from './spreadsheet.js';
import { NOT_MANDARIN, matchReadings } from './wiktionary.js';

const HSK = 'local/word-list-sources/hsk30-expanded.csv';
const TOCFL = 'local/word-list-sources/8000zhuyin_202307.zip';
const WIKTIONARY = 'local/measure-words/kaikki.org-dictionary-Chinese.jsonl.gz';
const MEASURE_WORDS = 'data/measure-words/measure-words.tsv';
const TARGET = 'data/parts-of-speech/parts-of-speech.tsv';
const MOST = 3;

// Words the TOCFL sheet marks as state verbs (Vs), which would make them
// adjectives, and the HSK list doesn't mark: put right by hand.
const BY_HAND = { '為什麼|wei4shen2me5': ['adverb'], '害怕|hai4pa4': ['verb'] };

const letterOf = Object.fromEntries(Object.entries(KINDS).map(([letter, kind]) => [kind, letter]));

// What each source calls them. The TOCFL's are finer: its state verbs (Vs:
// 高興, 漂亮) are what the HSK and this app call adjectives, while those that
// take an object (Vst: 喜歡, 知道) are verbs. An auxiliary (Vaux: 能, 可以) is
// a verb here; the HSK's "Aux" is a particle (助词: 的, 了).
const LIST_LABELS = {
  N: 'noun',
  Name: 'noun',
  V: 'verb',
  Vi: 'verb',
  Vp: 'verb',
  Vst: 'verb',
  Vpt: 'verb',
  Vaux: 'verb',
  'V-sep': 'verb',
  'Vp-sep': 'verb',
  Adj: 'adjective',
  Vs: 'adjective',
  'Vs-attr': 'adjective',
  'Vs-pred': 'adjective',
  'Vs-sep': 'adjective',
  Adv: 'adverb',
  M: 'measureWord',
  Num: 'number',
  Pron: 'pronoun',
  Pr: 'pronoun',
  Det: 'determiner',
  Conj: 'conjunction',
  Prep: 'preposition',
  Ptc: 'particle',
  Aux: 'particle',
  Intj: 'interjection',
  Prefix: 'prefix',
  Suffix: 'suffix',
};
// Left out: phrases and proverbs (a label would say little), and "character".
const WIKTIONARY_LABELS = {
  noun: 'noun',
  name: 'noun',
  verb: 'verb',
  adj: 'adjective',
  adv: 'adverb',
  classifier: 'measureWord',
  num: 'number',
  pron: 'pronoun',
  det: 'determiner',
  conj: 'conjunction',
  prep: 'preposition',
  particle: 'particle',
  intj: 'interjection',
  prefix: 'prefix',
  suffix: 'suffix',
};

const unknown = new Map();
function kindsIn(cell) {
  return cell
    .split('/')
    .map((label) => label.trim())
    .filter(Boolean)
    .flatMap((label) => {
      if (!LIST_LABELS[label]) {
        unknown.set(label, (unknown.get(label) ?? 0) + 1);
        return [];
      }
      return [LIST_LABELS[label]];
    });
}

const linesOf = (file) =>
  fs
    .readFileSync(file, 'utf8')
    .split('\n')
    .filter((line) => line !== '' && !line.startsWith('#'))
    .map((line) => line.split('\t'));

// Adds kinds to a word, each once, in the order they come.
function add(table, id, kinds) {
  if (kinds.length > 0) {
    table.set(id, [...new Set([...(table.get(id) ?? []), ...kinds])]);
  }
}

// A reading's letters and tones apart, however it is written: "yīyàng" and
// "yi1yang4" are both { letters: "yiyang", tones: "14" }. A neutral tone is
// left out, as one source writes it where another doesn't.
const TONE_OF_MARK = { '\u0304': '1', '\u0301': '2', '\u030c': '3', '\u0306': '3', '\u0300': '4' };
function apart(marked) {
  const letters = marked.normalize('NFD').toLowerCase();
  return {
    letters: letters.replace(/u\u0308/g, 'v').replace(/ɑ/g, 'a').replace(/[^a-z]/g, ''),
    tones: [...letters].map((character) => TONE_OF_MARK[character] ?? '').join(''),
  };
}

// The app's list words a source's row stands for: those written so and read
// so. Where the list has the word in one reading only, that is the one
// (the app's reading may differ by a neutral tone or be the mainland's).
function listWords(words, readings) {
  const pinyins = new Set(words.map((word) => word.pinyin));
  if (pinyins.size <= 1) {
    return words;
  }
  const wanted = readings.map(apart);
  const read = words.map((word) => ({ word, ...apart(formatPinyin(word.pinyin)) }));
  const same = read.filter((one) => wanted.some((other) => one.letters === other.letters && one.tones === other.tones));
  return same.map((one) => one.word);
}

function byForm(file, column) {
  const table = new Map();
  for (const [, simplified, traditional, pinyin] of linesOf(file)) {
    const form = column === 'simplified' ? simplified : traditional;
    table.set(form, [...(table.get(form) ?? []), { id: `${traditional}|${pinyin}`, pinyin }]);
  }
  return table;
}

// ---- HSK 3.0 ----

const fromHsk = new Map();
const hskWords = byForm('data/wordlists/hsk/hsk-3.0.tsv', 'simplified');
const [header, ...hskRows] = fs.readFileSync(HSK, 'utf8').trim().split('\n').map(splitCsvLine);
for (const row of hskRows) {
  const column = (name) => (row[header.indexOf(name)] ?? '').trim();
  if (column('Example') !== '') {
    continue; // only illustrates a prefix or suffix (build-word-lists.js)
  }
  for (const word of listWords(hskWords.get(column('Simplified')) ?? [], column('Pinyin').split('|'))) {
    add(fromHsk, word.id, kindsIn(column('POS')));
  }
}

// ---- TOCFL ----

const fromTocfl = new Map();
const tocflWords = byForm('data/wordlists/tocfl/tocfl.tsv', 'traditional');
const workbook = filesInZip(fs.readFileSync(TOCFL)).find((file) => file.name.endsWith('.xlsx'));
// "車(子)" is 車 and 車子, "你/妳" two words; notes in zhuyin are dropped.
const formsOf = (cell) =>
  cell
    .replace(/\([˙ˊˇˋ\u3105-\u312f]+\)/g, '')
    .split('/')
    .map((form) => form.trim())
    .filter(Boolean)
    .flatMap((form) => (/\(.*\)/.test(form) ? [form.replace(/\(.*?\)/g, ''), form.replace(/[()]/g, '')] : [form]));
for (const sheet of sheetsOf(workbook.read())) {
  const [captions = [], ...rows] = sheet.rows;
  const wordColumn = captions.findIndex((caption) => caption.includes('Vocabulary'));
  const kindColumn = captions.findIndex((caption) => /詞類|Part of Speech/i.test(caption));
  if (wordColumn < 0 || kindColumn < 0) {
    continue;
  }
  for (const row of rows) {
    const readings = formsOf(row[wordColumn + 1] || '');
    for (const form of formsOf(row[wordColumn] || '')) {
      for (const word of listWords(tocflWords.get(form) ?? [], readings)) {
        add(fromTocfl, word.id, kindsIn(row[kindColumn] || ''));
      }
    }
  }
}

// ---- Wiktionary ----

const readings = new Map();
for (const [traditional, , pinyin] of linesOf('data/cedict/dictionary.tsv')) {
  readings.set(traditional, [...(readings.get(traditional) ?? []), pinyin]);
}
// Meanings nobody learning today's Mandarin needs a label for.
const OUT_OF_USE = /^(obsolete|archaic|dated|historical|rare|no-gloss|alt-of|form-of)$/;
const fromWiktionary = new Map();
const lines = readline.createInterface({ input: fs.createReadStream(WIKTIONARY).pipe(zlib.createGunzip()), crlfDelay: Infinity });
for await (const line of lines) {
  const entry = JSON.parse(line);
  const kind = WIKTIONARY_LABELS[entry.pos];
  const known = readings.get(entry.word);
  if (!kind || !known) {
    continue;
  }
  const inUse = (entry.senses ?? []).some(
    (sense) => (sense.glosses ?? []).length > 0 && !(sense.tags ?? []).some((tag) => NOT_MANDARIN.test(tag) || OUT_OF_USE.test(tag)),
  );
  if (!inUse) {
    continue;
  }
  for (const pinyin of matchReadings(entry, known).matching) {
    add(fromWiktionary, `${entry.word}|${pinyin}`, [kind]);
  }
}

// A traditional form put right by hand (算賬 to 算帳) that no source has takes what Wiktionary
// says of the other spelling: it is the same word.
for (const [, , pinyin, wrong, right] of linesOf('data/wordlists/form-fixes.tsv')) {
  const id = `${right}|${pinyin}`;
  if (!fromHsk.has(id) && !fromTocfl.has(id) && !fromWiktionary.has(id)) {
    add(fromWiktionary, id, fromWiktionary.get(`${wrong}|${pinyin}`) ?? []);
  }
}

// ---- Together ----

const withMeasureWord = new Set(linesOf(MEASURE_WORDS).map(([traditional, pinyin]) => `${traditional}|${pinyin}`));
const nounsAdded = [];
const out = [];
const counts = { h: 0, t: 0, w: 0 };
for (const id of new Set([...fromHsk.keys(), ...fromTocfl.keys(), ...fromWiktionary.keys()])) {
  const source = fromHsk.has(id) ? 'h' : fromTocfl.has(id) ? 't' : 'w';
  const kinds = (BY_HAND[id] ?? { h: fromHsk, t: fromTocfl, w: fromWiktionary }[source].get(id)).slice(0, MOST);
  const calledNoun = [fromHsk, fromTocfl, fromWiktionary].some((table) => table.get(id)?.includes('noun'));
  if (!kinds.includes('noun') && kinds.length < MOST && calledNoun && withMeasureWord.has(id)) {
    kinds.push('noun');
    nounsAdded.push(id);
  }
  counts[source] += 1;
  out.push([...id.split('|'), kinds.map((kind) => letterOf[kind]).join(''), source].join('\t'));
}
out.sort();
let kaikkiDate = 'unknown';
try {
  kaikkiDate = fs.readFileSync('local/measure-words/kaikki-date.txt', 'utf8').trim();
} catch {
  // not written down: the header says "unknown"
}
fs.mkdirSync('data/parts-of-speech', { recursive: true });
fs.writeFileSync(TARGET, `# HSK 3.0 (ivankra/hsk30); TOCFL 2023; Wiktionary via kaikki.org ${kaikkiDate}\n${out.join('\n')}\n`);
console.log(`Wrote ${TARGET}: ${out.length} words (${counts.h} HSK, ${counts.t} TOCFL, ${counts.w} Wiktionary). Labels not known:`, Object.fromEntries(unknown));
console.log(`Also nouns, by their measure words (${nounsAdded.length}): ${nounsAdded.join(' ')}`);
for (const [name, file] of [['HSK 3.0', 'data/wordlists/hsk/hsk-3.0.tsv'], ['HSK 2.0', 'data/wordlists/hsk/hsk-2.0.tsv'], ['TOCFL', 'data/wordlists/tocfl/tocfl.tsv']]) {
  const ids = linesOf(file).map(([, , traditional, pinyin]) => `${traditional}|${pinyin}`);
  const without = ids.filter((id) => !fromHsk.has(id) && !fromTocfl.has(id) && !fromWiktionary.has(id));
  console.log(`${name}: ${ids.length - without.length} of ${ids.length}; without: ${without.slice(0, 12).join(' ')}`);
}
