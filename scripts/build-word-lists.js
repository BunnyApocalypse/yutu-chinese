// Builds the ready-made word lists in data/wordlists/: the HSK lists from two
// openly licensed projects, and the TOCFL list from the file its own
// committee publishes. The Words tab offers these lists ("Add a ready-made
// list").
//
// Run by hand when the lists should be refreshed:
//
//     node scripts/build-word-lists.js
//
// Like the dictionary scripts it uses the internet and is not part of
// `npm run dev` or `npm run build`. Both sources are fetched at a fixed
// version, so a run gives the same result until the versions below are
// changed. (The TOCFL file has no versions; its name carries its date.) See
// the README in each folder of data/wordlists/ for the sources and licenses.
//
// Each source is downloaded once and kept in local/word-list-sources/
// (git-ignored, see local/README.md); later runs read it from there. Delete
// a file there to fetch it again.
//
// Each list is one file with tabs between the columns:
//
//     level, simplified, traditional, pinyin, meaning
//
// Pinyin is written as in the app's word lists (see tidyPinyin in
// src/words.js). The meaning is left empty wherever the app's dictionary
// (data/cedict/dictionary.tsv) has the word with that reading, which is
// nearly always: the app then proposes a meaning from the dictionary, as it
// does for a word typed by hand. Lines starting with # are comments.

import fs from 'node:fs';
import crypto from 'node:crypto';

import { tidyPinyin, splitCsvLine } from '../src/words.js';
import { readDictionary, lookUp, readTypedPinyin } from '../src/dictionary.js';
import { filesInZip, sheetsOf } from './spreadsheet.js';

// HSK 3.0 as the test uses it: the examination syllabus of November 2025, from
// the query service of the test's own site (https://www.chinesetest.cn/syllabus).
const HSK2025_SOURCE = 'https://www.chinesetest.cn/api/hsk/outline/glossaryPage?current=1&size=12000';
// HSK 3.0 as the standard of 2021 had it (GF 0025-2021), which the app offered
// until 2026-12-28: https://github.com/ivankra/hsk30, MIT license.
const HSK3_VERSION = '4ff9e3915ce87baaecd7ebe263085573a4ea3192';
const HSK3_SOURCE = `https://raw.githubusercontent.com/ivankra/hsk30/${HSK3_VERSION}/hsk30-expanded.csv`;
// HSK 2.0 (2012): https://github.com/glxxyz/hskhsk.com, MIT license.
const HSK2_VERSION = '8a6f229c699e2fd7ac8708156c55c3afb2be7e1f';
const hsk2Source = (level) =>
  `https://raw.githubusercontent.com/glxxyz/hskhsk.com/${HSK2_VERSION}/data/lists/` +
  encodeURIComponent(`HSK Official With Definitions 2012 L${level}.txt`);

const FOLDER = 'data/wordlists/hsk';

// TOCFL (2023): the word list of Taiwan's Test of Chinese as a Foreign
// Language, as published by the test's steering committee.
const TOCFL_SOURCE = 'https://tocfl.edu.tw/assets/files/vocabulary/8000zhuyin_202307.zip';
// The file's SHA-256 checksum, downloaded 2026-11-04. The address carries no
// version that could not be swapped, so the file is checked against this: a
// different file stops the script (docs/supply-chain.md). If the committee
// publishes a corrected file on purpose, look at what changed, then put the
// new checksum here.
const TOCFL_SHA256 = '58230c93b9f0193411548365e19260c3245c15cf5779198528f4a7eefb6595b9';
const TOCFL_FOLDER = 'data/wordlists/tocfl';

// The file at `address`, from local/word-list-sources/ if it was fetched
// before, otherwise from the internet (and then kept there).
const SOURCES = 'local/word-list-sources';
async function downloadBytes(address) {
  const kept = `${SOURCES}/${decodeURIComponent(address.split('/').pop())}`;
  if (fs.existsSync(kept)) {
    return fs.readFileSync(kept);
  }
  console.log(`Downloading ${address}`);
  const response = await fetch(address);
  if (!response.ok) {
    throw new Error(`Could not download ${address}: ${response.status}`);
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  fs.mkdirSync(SOURCES, { recursive: true });
  fs.writeFileSync(kept, bytes);
  return bytes;
}

const download = async (address) => (await downloadBytes(address)).toString('utf8');

const dictionary = readDictionary(fs.readFileSync('data/cedict/dictionary.tsv', 'utf8'));
// The same as the app reads it, with the forms of preferred-forms.tsv that CC-CEDICT lacks
// (峰迴路轉) added.
const appDictionary = readDictionary(
  fs.readFileSync('data/cedict/dictionary.tsv', 'utf8'),
  fs.readFileSync('data/cedict/preferred-forms.tsv', 'utf8'),
);
// True if the app's dictionary has this word with this reading.
const inDictionary = (traditional, pinyin) =>
  lookUp(appDictionary, traditional).some(
    (entry) => entry.traditional === traditional && entry.pinyin === pinyin,
  );

// Writes one list. words: [{ level, simplified, traditional, pinyin, meaning }]
// and, for a word in a group inside its level, `group`: the group's number
// within the level and its name ("03 Education 教育"), which goes in a sixth
// column. A word listed twice (at two levels, or as two variants that come to
// the same thing) is kept at its first, lower level.
function writeList(file, title, source, words, folder = FOLDER) {
  const seen = new Set();
  const lines = [];
  for (const word of words) {
    const id = `${word.traditional}|${word.pinyin}`;
    if (seen.has(id)) {
      continue;
    }
    seen.add(id);
    const meaning = inDictionary(word.traditional, word.pinyin) ? '' : word.meaning || '';
    lines.push([word.level, word.simplified, word.traditional, word.pinyin, meaning, word.group || ''].join('\t').trimEnd());
  }
  fs.writeFileSync(`${folder}/${file}`, `# ${title}\n# Source: ${source}\n${lines.join('\n')}\n`);
  const noMeaning = words.filter((word) => !word.meaning && !inDictionary(word.traditional, word.pinyin));
  if (noMeaning.length > 0) {
    console.log(`  Without a meaning (add them to extra-meanings.tsv): ${noMeaning.map((word) => `${word.simplified} ${word.pinyin}`).join(', ')}`);
  }
  const own = lines.filter((line) => (line.split('\t')[4] || '') !== '').length;
  console.log(`Wrote ${folder}/${file}: ${lines.length} words, ${own} with a meaning of their own.`);
}

// ---- Groups inside a level ----
//
// The HSK lists are alphabetical inside each level, which is no order to
// learn words in. For the lower levels there is a file per level in
// data/wordlists/hsk/groups/ ("hsk-3.0-1.tsv") that sorts the level's words
// into small themed groups, in an order for learning: one word per line with
// the columns group number, group name, simplified, pinyin. These files were
// written for this project (see the README there), not taken from the HSK.

// Returns `words` with those of each level that has a groups file put in
// that file's order and given their `group`. Levels keep their places in
// the list. A level that has groups already (TOCFL's topics) is left alone.
//
// folder: the list's folder; the group files are in its "groups" folder
function withGroups(words, listId, folder = FOLDER) {
  const result = [...words];
  for (const level of new Set(words.map((word) => word.level))) {
    const file = `${folder}/groups/${listId}-${level}.tsv`;
    if (!fs.existsSync(file)) {
      continue;
    }
    // Where each word comes in the file, and its group: "simplified pinyin" → { place, group }.
    const placed = new Map();
    for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
      if (line.trim() === '' || line.startsWith('#')) {
        continue;
      }
      const [number, name, simplified, pinyin] = line.split('\t');
      placed.set(`${simplified} ${pinyin}`, { place: placed.size, group: `${number.padStart(2, '0')} ${name}` });
    }
    const keyOf = (word) => `${word.simplified} ${word.pinyin}`;
    const places = result.flatMap((word, index) => (word.level === level ? [index] : []));
    const missing = places.map((index) => result[index]).filter((word) => !placed.has(keyOf(word)));
    // A word the file lacks goes last, in no group. That is as it should be
    // for a word also listed at a lower level, which writeList leaves out
    // here; a test checks that no word that is written is without a group.
    if (missing.length > 0) {
      console.log(`  Not in ${file}: ${missing.map(keyOf).join(', ')}`);
    }
    const placeOf = (word) => placed.get(keyOf(word))?.place ?? Infinity;
    const inOrder = places
      .map((index) => result[index])
      // sort() keeps words with the same key (two traditional forms) as they were.
      .sort((a, b) => placeOf(a) - placeOf(b) || 0);
    places.forEach((index, position) => {
      result[index] = { ...inOrder[position], group: placed.get(keyOf(inOrder[position]))?.group };
    });
    console.log(`  ${listId} level ${level}: ${new Set([...placed.values()].map((entry) => entry.group)).size} groups`);
  }
  return result;
}

// ---- Matching a listed word to the dictionary ----

const withoutTones = (pinyin) => pinyin.toLowerCase().replace(/[1-5']/g, '');
const tones = (pinyin) => pinyin.replace(/[^1-5]/g, '');

// The candidate that fits a reading best: the same letters, and as many of
// the same tones as possible; among equals, the one written `traditional`
// if that is given, otherwise the first. With no reading to go by, the only
// candidate. Comparing letters alone also matches readings that differ in
// how they are written down: "wan2r5" and "wanr2", "Mei3yuan2" and "mei3yuan2".
function bestMatch(candidates, pinyin, traditional = null) {
  if (pinyin === null) {
    return candidates.length === 1 ? candidates[0] : null;
  }
  const sameLetters = candidates.filter(
    (candidate) => withoutTones(candidate.pinyin) === withoutTones(pinyin),
  );
  const agreement = (candidate) =>
    [...tones(candidate.pinyin)].filter((tone, index) => tone === tones(pinyin)[index]).length +
    (candidate.traditional === traditional ? 0.5 : 0);
  // sort() keeps the dictionary's order among candidates that fit equally.
  return sameLetters.sort((a, b) => agreement(b) - agreement(a))[0] || null;
}

// The dictionary's entries for a word written this way in simplified.
const dictionaryEntries = (simplified) =>
  lookUp(dictionary, simplified).filter((entry) => entry.simplified === simplified);

// ---- Readings put right by hand ----
//
// Matching by tones sometimes picks a rarer dictionary entry than the word
// the list means (说法 "to expound Buddhist teachings" for shuōfǎ). The
// corrections are in data/wordlists/reading-fixes.tsv, which says more.
const readingFixes = fs
  .readFileSync('data/wordlists/reading-fixes.tsv', 'utf8')
  .split('\n')
  .filter((line) => line !== '' && !line.startsWith('#'))
  .map((line) => {
    const [list, simplified, wrong, right] = line.split('\t');
    return { list, simplified, wrong, right, used: false };
  });

// `words` of the list `listId`, with each correction applied: the word takes
// the traditional form and reading of the dictionary entry meant.
function corrected(listId, words) {
  return words.map((word) => {
    const fix = readingFixes.find(
      (candidate) => candidate.list === listId && candidate.simplified === word.simplified && candidate.wrong === word.pinyin,
    );
    if (!fix) {
      return word;
    }
    // The entry with the word's own traditional form, where there is one
    // (着 zhuó is both 著 and a variant written 着 in the dictionary).
    const entries = dictionaryEntries(word.simplified).filter((candidate) => candidate.pinyin === fix.right);
    const entry = entries.find((candidate) => candidate.traditional === word.traditional) || entries[0];
    if (!entry) {
      throw new Error(`reading-fixes.tsv: the dictionary has no ${word.simplified} ${fix.right}`);
    }
    fix.used = true;
    return { ...word, traditional: entry.traditional, pinyin: entry.pinyin };
  });
}

// ---- Traditional forms put right by hand ----
//
// Matching can also pick a spelling that is not Taiwan's standard form (咨詢
// for 諮詢), or list one word twice in two spellings (那裡 and 那裏). The
// corrections are in data/wordlists/form-fixes.tsv, which says more. A word
// that comes to the same ID as another is left out by writeList.
const formFixes = fs
  .readFileSync('data/wordlists/form-fixes.tsv', 'utf8')
  .split('\n')
  .filter((line) => line !== '' && !line.startsWith('#'))
  .map((line) => {
    const [list, simplified, pinyin, wrong, right] = line.split('\t');
    return { list, simplified, pinyin, wrong, right, used: false };
  });

// `words` of the list `listId`, with each form correction applied ("hsk"
// stands for all HSK lists).
function withFormFixes(listId, words) {
  return words.map((word) => {
    const fix = formFixes.find(
      (candidate) =>
        (candidate.list === listId || (candidate.list === 'hsk' && listId.startsWith('hsk-'))) &&
        candidate.simplified === word.simplified &&
        candidate.pinyin === word.pinyin &&
        // The right form already: put right in the dictionary's lookup
        // (preferred-forms.tsv, which takes these corrections too).
        (candidate.wrong === word.traditional || candidate.right === word.traditional),
    );
    if (!fix) {
      return word;
    }
    // A word with a meaning of its own (難以想象, in extra-meanings.tsv) is
    // in the dictionary under neither form, and keeps that meaning.
    if (!inDictionary(fix.right, fix.pinyin) && inDictionary(fix.wrong, fix.pinyin)) {
      throw new Error(`form-fixes.tsv: the dictionary has no ${fix.right} ${fix.pinyin} (run build-preferred-forms.js first)`);
    }
    fix.used = true;
    return { ...word, traditional: fix.right };
  });
}

// ---- HSK 3.0 ----

// Readings and meanings for the few terms CC-CEDICT does not have.
const extra = new Map(
  fs
    .readFileSync(`${FOLDER}/extra-meanings.tsv`, 'utf8')
    .split('\n')
    .filter((line) => line !== '' && !line.startsWith('#'))
    .map((line) => line.split('\t'))
    .map(([simplified, pinyin, meaning, traditional]) => [simplified, { pinyin, meaning, traditional }]),
);

const hsk3 = [];
const hsk3LeftOut = [];
const [header, ...rows] = (await download(HSK3_SOURCE)).trim().split('\n').map(splitCsvLine);
const column = (row, name) => row[header.indexOf(name)].trim();
for (const row of rows) {
  // A row marked as an example only illustrates a prefix or suffix on the
  // list (第二 for 第); it is not itself a term.
  if (column(row, 'Example') !== '') {
    continue;
  }
  const simplified = column(row, 'Simplified');
  // The source names the matching CC-CEDICT entry as 愛好|爱好[ai4 hao4]:
  // that gives the traditional form and the reading in the dictionary's
  // own spelling.
  const key = column(row, 'CEDICT').match(/^([^|]+)\|[^[]+\[([^\]]+)\]$/);
  let word;
  if (key) {
    // The source was made from an older CC-CEDICT. Where today's dictionary
    // writes the entry differently (another traditional variant, a neutral
    // tone, an erhua reading), the word is taken as the dictionary has it
    // now, so that the app finds its meaning there.
    const now = bestMatch(dictionaryEntries(simplified), tidyPinyin(key[2]), key[1]);
    word = now
      ? { traditional: now.traditional, pinyin: now.pinyin }
      : { traditional: key[1], pinyin: tidyPinyin(key[2]), meaning: extra.get(simplified)?.meaning };
  } else if (extra.has(simplified)) {
    word = {
      traditional: column(row, 'Traditional').split('|')[0],
      pinyin: tidyPinyin(extra.get(simplified).pinyin),
      meaning: extra.get(simplified).meaning,
    };
  }
  if (!word || word.pinyin === null) {
    hsk3LeftOut.push(simplified);
    continue;
  }
  hsk3.push({ level: column(row, 'Level'), simplified, ...word });
}
// Before the HSK 2.0 and TOCFL lists below take readings from this one.
hsk3.splice(0, hsk3.length, ...withFormFixes('hsk-3.0', corrected('hsk-3.0', hsk3)));
writeList('hsk-3.0.tsv', 'HSK 3.0 (2021): levels 1 to 6 and 7-9', `ivankra/hsk30 at ${HSK3_VERSION}`, withGroups(hsk3, 'hsk-3.0'));
if (hsk3LeftOut.length > 0) {
  console.log(`  Left out, for want of a reading: ${hsk3LeftOut.join(' ')}`);
}

// ---- HSK 3.0, the examination syllabus of 2025 ----
//
// The official list has each word in simplified characters with its pinyin in
// tone marks as it is spoken (不客气 bú kèqi), its parts of speech and its
// level: no traditional forms and no meanings. A word that is also on the
// list of 2021 above, read the same, takes its forms from there, corrections
// by hand and all, so it is the same word with the same ID. Any other is
// matched to the dictionary.

// The syllabus's list: from local/word-list-sources/ if it is there,
// otherwise from the site (which answers only to POST).
async function hsk2025Records() {
  const kept = `${SOURCES}/hsk-2025-glossary.json`;
  if (!fs.existsSync(kept)) {
    console.log(`Downloading ${HSK2025_SOURCE}`);
    const response = await fetch(HSK2025_SOURCE, { method: 'POST' });
    if (!response.ok) {
      throw new Error(`Could not download ${HSK2025_SOURCE}: ${response.status}`);
    }
    fs.mkdirSync(SOURCES, { recursive: true });
    fs.writeFileSync(kept, Buffer.from(await response.arrayBuffer()));
  }
  // Type 1 is the numbered word list; the others are 231 proper names (春节, 老张).
  const records = JSON.parse(fs.readFileSync(kept, 'utf8')).data.records.filter((record) => record.type === 1);
  if (records.length !== 11000) {
    throw new Error(`The HSK syllabus has 11,000 words, not ${records.length}`);
  }
  return records;
}

// How far a dictionary reading ("bu4ke4qi5") is from the list's in tone marks
// ("bú kèqi"): null if the letters differ, otherwise how many syllables have
// another tone, one that is neutral in only one of the two counting half. The
// tones of 不 and 一 are left out, since the list writes them as spoken.
function toneDistance(simplified, numbered, marked) {
  const listed = readTypedPinyin(marked);
  const syllables = numbered.toLowerCase().match(/[a-z:']+[1-5]/g) || [];
  if (listed === null || listed.letters !== withoutTones(numbered).replace(/u:/g, 'v')) {
    return null;
  }
  const characters = Array.from(simplified);
  let end = 0; // where the syllable ends among the letters
  let distance = 0;
  for (const [index, syllable] of syllables.entries()) {
    const start = end;
    end += syllable.replace(/[^a-z]/g, '').length;
    const own = Number(syllable.at(-1));
    const theirs = listed.tones.find(({ at }) => at >= start && at < end)?.tone ?? 5;
    if (own !== theirs && !'不一'.includes(characters[index])) {
      distance += own === 5 || theirs === 5 ? 0.5 : 1;
    }
  }
  return distance;
}

// Entries that stand for another word in traditional, or for two, decided by
// hand (data/wordlists/hsk/forms-2025.tsv): "于 yú" → its forms and reading.
const hsk2025Forms = new Map(
  fs
    .readFileSync(`${FOLDER}/forms-2025.tsv`, 'utf8')
    .split('\n')
    .filter((line) => line !== '' && !line.startsWith('#'))
    .map((line) => line.split('\t'))
    .map(([listed, marked, forms, pinyin]) => [`${listed} ${marked}`, { forms: forms.split('/'), pinyin, used: false }]),
);

const HSK2025_LEVELS = { 一: '1', 二: '2', 三: '3', 四: '4', 五: '5', 六: '6', 七: '7-9' };
const hsk2025 = [];
const hsk2025LeftOut = [];
const hsk2025Unsure = [];
const hsk3Forms = new Map();
for (const word of hsk3) {
  hsk3Forms.set(word.simplified, [...(hsk3Forms.get(word.simplified) || []), word]);
}
for (const record of await hsk2025Records()) {
  // 花1 and 花2 are one word to the app where they are read alike.
  const simplified = record.word.replace(/\d+$/, '');
  // "四级（五级）": level 4, with a further use at level 5.
  const level = HSK2025_LEVELS[record.levelName[0]];
  // "shéi/shuí": two ways of saying it, the first the usual one.
  const marked = record.pinyin.split('/')[0];
  const nearest = (candidates) =>
    candidates
      .map((candidate) => ({ candidate, distance: toneDistance(simplified, candidate.pinyin, marked) }))
      .filter(({ distance }) => distance !== null)
      // sort() keeps the order of those that fit equally.
      .sort((a, b) => a.distance - b.distance)[0];
  // As the app looks a word up, with Taiwan's usual spelling first
  // (preferred-forms.tsv).
  const entries = lookUp(appDictionary, simplified).filter((entry) => entry.simplified === simplified);
  const byHand = hsk2025Forms.get(`${record.word} ${marked}`);
  if (byHand) {
    byHand.used = true;
    for (const form of byHand.forms) {
      const own = entries.filter((entry) => entry.traditional === form);
      const entry = byHand.pinyin ? own.find(({ pinyin }) => pinyin === byHand.pinyin) : nearest(own)?.candidate;
      if (!entry) {
        throw new Error(`forms-2025.tsv: the dictionary has no ${form} for ${record.word} ${marked}`);
      }
      hsk2025.push({ level, simplified, traditional: entry.traditional, pinyin: entry.pinyin });
    }
    continue;
  }
  const before = nearest(hsk3Forms.get(simplified) || []);
  const inDictionaryNow = nearest(entries);
  const found = before && before.distance <= (inDictionaryNow?.distance ?? Infinity) + 0.5 ? before : inDictionaryNow;
  if (found) {
    if (found.distance > 0) {
      hsk2025Unsure.push(`${level} ${simplified} ${marked} → ${found.candidate.pinyin}`);
    }
    const { traditional, pinyin, meaning } = found.candidate;
    hsk2025.push({ level, simplified, traditional, pinyin, meaning });
  } else if (extra.has(simplified)) {
    const own = extra.get(simplified);
    hsk2025.push({ level, simplified, traditional: own.traditional, pinyin: tidyPinyin(own.pinyin), meaning: own.meaning });
  } else {
    hsk2025LeftOut.push(`${level} ${simplified} ${marked}`);
  }
}
const unusedForms2025 = [...hsk2025Forms].filter(([, { used }]) => !used).map(([listed]) => listed);
if (unusedForms2025.length > 0) {
  throw new Error(`forms-2025.tsv: not on the list: ${unusedForms2025.join(', ')}`);
}
writeList(
  'hsk-2025.tsv',
  'HSK 3.0, the examination syllabus of November 2025: levels 1 to 6 and 7-9',
  'https://www.chinesetest.cn/syllabus',
  withGroups(withFormFixes('hsk-2025', corrected('hsk-2025', hsk2025)), 'hsk-2025'),
);
fs.writeFileSync(`${SOURCES}/hsk-2025-report.txt`, `Left out:\n${hsk2025LeftOut.join('\n')}\n\nRead otherwise:\n${hsk2025Unsure.join('\n')}\n`);
console.log(`  ${hsk2025LeftOut.length} left out, ${hsk2025Unsure.length} read otherwise than listed: see ${SOURCES}/hsk-2025-report.txt`);

// ---- HSK 2.0 ----

// The source leaves the tone number off some neutral syllables ("bao1zi").
function withNeutralTones(reading) {
  return reading.trim().replace(/([a-z:]+)(?![a-z:]*[1-5])$/i, '$15');
}

// The source's own traditional forms and tones cannot be used as they are:
// the traditional column was converted character by character (后面 for
// 後面, 手表 for 手錶), and the pinyin has tones as they are spoken (yi4qi3)
// where dictionaries write them as they are listed (yi1qi3). So each word is
// matched to the same word in the HSK 3.0 list above or, failing that, in the
// dictionary, and takes its traditional form and reading from there. The
// source's reading decides between several candidates (长 cháng and zhǎng).
const hsk3BySimplified = new Map();
for (const word of hsk3) {
  hsk3BySimplified.set(word.simplified, [...(hsk3BySimplified.get(word.simplified) || []), word]);
}

const hsk2 = [];
const hsk2LeftOut = [];
let hsk2AsInSource = 0;
for (const level of [1, 2, 3, 4, 5, 6]) {
  // The files begin with a mark that says they are UTF-8; it is not text.
  const text = (await download(hsk2Source(level))).replace(/^\uFEFF/, '');
  for (const line of text.split('\n')) {
    const [simplified, traditional, numbered, , meaning] = line.trim().split('\t');
    if (!simplified || !numbered) {
      continue;
    }
    // A character with two readings ("chang2, zhang3") is two words.
    for (const reading of numbered.split(',')) {
      const pinyin = tidyPinyin(reading.trim()) ?? tidyPinyin(withNeutralTones(reading));
      const match =
        bestMatch(hsk3BySimplified.get(simplified) || [], pinyin) ||
        bestMatch(dictionaryEntries(simplified), pinyin);
      if (match) {
        hsk2.push({ level: String(level), simplified, traditional: match.traditional, pinyin: match.pinyin, meaning: match.meaning });
      } else if (extra.has(simplified)) {
        // In neither: written out by hand in extra-meanings.tsv.
        const own = extra.get(simplified);
        hsk2.push({ level: String(level), simplified, traditional: own.traditional, pinyin: tidyPinyin(own.pinyin), meaning: own.meaning });
      } else if (pinyin !== null) {
        // Not there either: taken as the source has it, with its meaning.
        hsk2AsInSource += 1;
        hsk2.push({ level: String(level), simplified, traditional, pinyin, meaning });
      } else {
        hsk2LeftOut.push(`${simplified} (${reading.trim()})`);
      }
    }
  }
}
writeList('hsk-2.0.tsv', 'HSK 2.0 (2012): levels 1 to 6', `glxxyz/hskhsk.com at ${HSK2_VERSION}`, withGroups(withFormFixes('hsk-2.0', corrected('hsk-2.0', hsk2)), 'hsk-2.0'));
if (hsk2AsInSource > 0) {
  console.log(`  ${hsk2AsInSource} taken as the source has them: add them to extra-meanings.tsv.`);
}
if (hsk2LeftOut.length > 0) {
  console.log(`  Left out, for want of a reading: ${hsk2LeftOut.join(' ')}`);
}

// ---- TOCFL ----
//
// The committee publishes the list as a spreadsheet inside a zip file: one
// sheet per level, each word in traditional characters with its pinyin in
// tone marks, and no simplified forms or meanings. Each word is matched to
// the dictionary for those, by its characters and reading.

// Pinyin with tone marks, as the list has it, taken apart for comparing with
// the dictionary's numbered pinyin: its letters alone ("xuexi"), and the
// tones of its marked syllables in order ("22"). Neutral syllables have no
// mark. The list uses ă, ĭ and ŏ in places for ǎ, ǐ and ǒ.
const TONE_OF_MARK = { '\u0304': '1', '\u0301': '2', '\u030c': '3', '\u0306': '3', '\u0300': '4' };
function markedPinyin(text) {
  // "NFD" writes each marked letter as the letter followed by its marks.
  const apart = text.normalize('NFD').toLowerCase();
  return {
    letters: apart
      .replace(/u\u0308/g, 'v')
      .replace(/[^a-z]/g, ''),
    tones: [...apart].map((character) => TONE_OF_MARK[character] || '').join(''),
  };
}

// The list writes several things into one cell:
//   你/妳  nĭ             two ways of writing a word
//   爸爸/爸  bàba/bà       two words, each with its reading
//   車(子)  chē(zi)       a word with an optional part: 車 and 車子
//   名字(˙ㄗ)  míngzi      a note in zhuyin on how a syllable is said
// This gives every form such a cell stands for: the alternatives, each with
// and without its optional part, without the notes.
function formsOf(cell) {
  return cell
    .replace(/\([˙ˊˇˋ\u3105-\u312f]+\)/g, '') // zhuyin notes
    .replace(/ɑ/g, 'a') // a letter the list sometimes uses for "a"
    .split('/')
    .map((form) => form.trim())
    .filter((form) => form !== '')
    .flatMap((form) =>
      /\(.*\)/.test(form) ? [form.replace(/\(.*?\)/g, ''), form.replace(/[()]/g, '')] : [form],
    );
}

// How well a dictionary entry fits one of the list's readings: -1 if its
// letters differ; otherwise higher the more of its tones agree. An entry's
// Taiwan reading counts as well as its main one (垃圾 is lèsè in the list).
function tocflFit(entry, pinyin) {
  const { letters, tones: listedTones } = markedPinyin(pinyin);
  // An entry's own reading counts for a little more than its Taiwan
  // reading: 打 "to hit" is dǎ, and so, in Taiwan, is the entry for "dozen"
  // (dá on the mainland), which would otherwise fit the list's dǎ just as
  // well and come first.
  const fits = [entry.pinyin, ...(entry.pinyinTaiwan ? entry.pinyinTaiwan.split(', ') : [])]
    .filter((reading) => withoutTones(reading) === letters)
    .map((reading, index) => {
      const full = tones(reading).replace(/5/g, '');
      const own = index === 0 ? 1 : 0;
      return full === listedTones ? 100 + own : [...full].filter((tone, place) => tone === listedTones[place]).length;
    });
  return Math.max(-1, ...fits);
}

// The dictionary entry for a word of the list, given the readings its cell
// has, or null.
function tocflMatch(traditional, pinyins) {
  const candidates = lookUp(dictionary, traditional).filter((entry) => entry.traditional === traditional);
  const fit = (entry) => Math.max(...pinyins.map((pinyin) => tocflFit(entry, pinyin)));
  // Names (pinyin with a capital) come after other entries that fit as well.
  const isName = (entry) => /^[A-Z]/.test(entry.pinyin);
  // Where the list gives no tone (個 "ge") several entries fit equally. The
  // reading the HSK list has for the word decides then (個 is gè there).
  const inHsk = (entry) => hsk3.some((word) => word.traditional === entry.traditional && word.pinyin === entry.pinyin);
  const fitting = candidates
    .filter((entry) => fit(entry) >= 0)
    .sort(
      (a, b) => fit(b) - fit(a) || Number(isName(a)) - Number(isName(b)) || Number(inHsk(b)) - Number(inHsk(a)),
    );
  if (fitting.length > 0) {
    return fitting[0];
  }
  // No entry reads as the list does. Taiwan says some words differently from
  // any reading the dictionary has (血管 xiěguăn, 暫時 zhànshí), and the list
  // has slips of its own. A word of two or more characters that the
  // dictionary knows in exactly one way is that word all the same; a single
  // character with another reading is too uncertain.
  const words = candidates.filter((entry) => !isName(entry));
  return Array.from(traditional).length > 1 && words.length === 1 ? words[0] : null;
}

// The lower four levels sort their words under twelve topics ("contexts",
// 任務領域), the same in each. The app makes a deck of each topic inside its
// level, named in English (Claude's translation) and in the list's own words.
const TOCFL_TOPICS = {
  個人資料: 'Personal information',
  工作: 'Work',
  教育: 'Education',
  '房屋與家庭、環境': 'Home and surroundings',
  日常生活: 'Daily life',
  '閒暇時間、娛樂': 'Free time',
  與他人的關係: 'Other people',
  旅行: 'Travel',
  健康及身體照護: 'Health',
  購物: 'Shopping',
  飲食: 'Food and drink',
  其他: 'Other',
};

// The sheets that are levels, in order, and what the app calls each level.
const TOCFL_LEVELS = ['Novice 1', 'Novice 2', 'Level 1', 'Level 2', 'Level 3', 'Level 4', 'Level 5'];

// The committee's server is slow (the 10 MB file can take minutes), which
// is why the file is kept after the first run (see downloadBytes).
const tocflZip = await downloadBytes(TOCFL_SOURCE);
if (crypto.createHash('sha256').update(tocflZip).digest('hex') !== TOCFL_SHA256) {
  throw new Error(`${TOCFL_SOURCE} is not the file it was (its checksum differs): see TOCFL_SHA256.`);
}
const tocflSheets = sheetsOf(filesInZip(tocflZip).find((file) => file.name.endsWith('.xlsx')).read());
const tocfl = [];
const tocflLeftOut = [];
for (const levelName of TOCFL_LEVELS) {
  const sheet = tocflSheets.find((candidate) => candidate.name.includes(`(${levelName})`));
  // The first row holds the captions. The lower levels have a column for the
  // topic in front of the word.
  const [captions, ...rows] = sheet.rows;
  const wordColumn = captions.findIndex((caption) => caption.includes('Vocabulary'));
  // The topics of this level, numbered in the order the sheet has them.
  const groups = new Map();
  for (const row of rows) {
    const listed = (row[wordColumn] || '').trim();
    const pinyin = (row[wordColumn + 1] || '').trim();
    if (listed === '' || pinyin === '') {
      continue;
    }
    const topic = wordColumn > 0 ? row[0].trim() : '';
    if (topic !== '' && !groups.has(topic)) {
      if (!TOCFL_TOPICS[topic]) {
        throw new Error(`TOCFL has a topic this script does not know: ${topic}`);
      }
      groups.set(topic, `${String(groups.size + 1).padStart(2, '0')} ${TOCFL_TOPICS[topic]} ${topic}`);
    }
    const pinyins = formsOf(pinyin);
    for (const traditional of formsOf(listed)) {
      const match = tocflMatch(traditional, pinyins);
      if (match) {
        tocfl.push({
          // "Level 3" is level "3"; the two before level 1 keep their names.
          level: levelName.replace('Level ', ''),
          simplified: match.simplified,
          traditional,
          pinyin: match.pinyin,
          group: groups.get(topic),
        });
      } else {
        tocflLeftOut.push(`${traditional} ${pinyin}`);
      }
    }
  }
}
fs.mkdirSync(TOCFL_FOLDER, { recursive: true });
writeList('tocfl.tsv', 'TOCFL (2023): Novice 1 and 2, levels 1 to 5', TOCFL_SOURCE, withGroups(withFormFixes('tocfl', corrected('tocfl', tocfl)), 'tocfl', TOCFL_FOLDER), TOCFL_FOLDER);
console.log(`  ${tocflLeftOut.length} left out, not being in the dictionary with that reading: ${tocflLeftOut.join(', ')}`);

// A correction that matched nothing is out of date: the source or the
// dictionary changed. Look at it rather than carry it along.
const unused = readingFixes.filter((fix) => !fix.used);
if (unused.length > 0) {
  throw new Error(`reading-fixes.tsv: no word matched ${unused.map((fix) => `${fix.list} ${fix.simplified} ${fix.wrong}`).join(', ')}`);
}
const unusedForms = formFixes.filter((fix) => !fix.used);
if (unusedForms.length > 0) {
  throw new Error(`form-fixes.tsv: no word matched ${unusedForms.map((fix) => `${fix.list} ${fix.simplified} ${fix.wrong}`).join(', ')}`);
}
