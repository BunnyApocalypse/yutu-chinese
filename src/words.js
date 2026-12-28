// Adding words to the study list and looking after it: checking what was
// typed, reading a pasted list, working out which words are new, searching.
//
// Plain calculation: no page and no database, so it can be tested on its own.
// The page side is in wordsPanel.js.

import { wordId, formatPinyin } from './wordList.js';
import { radicalId } from './radicals.js';
import { t } from './text.js';
import { looksLikeSentence, readSentenceFields, clozeInBoth } from './sentences.js';
import { readTypedPinyin } from './dictionary.js';
import { isSyllables } from './pinyinSyllables.js';

// One reading in numbered pinyin: syllables of letters each followed by a
// tone number, with an optional apostrophe between them (nv3'er2). Latin
// capitals said by their names have no tone (卡拉OK, CC-CEDICT's "ka3 la1 O
// K"), so capitals without a number count too, as long as the reading has a
// syllable with one.
const READING_PATTERN = /^(?:[a-zA-Z]+[1-5]'?|[A-Z]+'?)+$/;
const PIECES = /[a-zA-Z]+[1-5]|[A-Z]+/g;

const pinyinHelp = () => t('check.pinyinHelp');

// Tidies numbered pinyin as typed, so the same reading is always stored the
// same way: "Xue2 xi2" stays capitalized but loses its space (or hyphen), ü
// and u: become v, an apostrophe goes before every later syllable that starts
// with a, e or o (nv3'er2) and nowhere else, and several readings are
// separated by a comma and a space.
// Returns null if it is not numbered pinyin.
export function tidyPinyin(text) {
  const readings = text
    .split(',')
    .map((reading) => reading.replace(/u:|ü/g, 'v').replace(/U:|Ü/g, 'V').replace(/[\s-]+/g, ''));
  if (readings.some((reading) => !READING_PATTERN.test(reading) || !/[a-zA-Z][1-5]/.test(reading))) {
    return null;
  }
  return readings
    .map((reading) =>
      reading
        .match(PIECES)
        // The apostrophe goes before a syllable only, not before letters
        // said by their names (卡拉OK is ka3la1OK).
        .map((piece, index) => (index > 0 && /^[aeo]/i.test(piece) && /[1-5]$/.test(piece) ? `'${piece}` : piece))
        .join(''),
    )
    .join(', ');
}

// Checks the fields of one word as typed or read from a list:
//   { traditional, simplified, pinyin, definition, pinyinTaiwan, pinyinAlso,
//     cardScript }
// Either of traditional and simplified may be left empty if they are the same.
//
// Returns { word } with the tidied word, or { problem, reason }: a sentence
// saying what is wrong, and a name for the reason that stays the same in
// every language ('pinyinMissing', 'meaningMissing', 'notPinyin'…), for
// code that acts on it (ankiImport.js).
export function checkWord(fields) {
  const clean = (text) => (text || '').replace(/\s+/g, ' ').trim();
  let traditional = clean(fields.traditional);
  let simplified = clean(fields.simplified);
  traditional = traditional || simplified;
  simplified = simplified || traditional;
  if (traditional === '') {
    return { problem: t('check.typeCharacters'), reason: 'typeCharacters' };
  }
  // A word has at least one Chinese character: a tester typed an English
  // word, and "word1", which went in (2026-10-14). (AA制 and X光 still do.)
  const hasHan = (text) => /\p{Script=Han}/u.test(text);
  if (!hasHan(traditional) || !hasHan(simplified)) {
    return { problem: t('check.notCharacters'), reason: 'notCharacters' };
  }
  // A space would hide a typing slip; | and # are used inside the IDs of
  // words and cards.
  if (/[\s|#]/.test(traditional + simplified)) {
    return { problem: t('check.noSpaces'), reason: 'noSpaces' };
  }
  // Array.from counts whole characters, where .length would count rare
  // characters twice.
  if (Array.from(traditional).length !== Array.from(simplified).length) {
    return { problem: t('check.sameLength'), reason: 'sameLength' };
  }

  if (clean(fields.pinyin) === '') {
    return { problem: t('check.pinyinMissing', { help: pinyinHelp() }), reason: 'pinyinMissing' };
  }
  const pinyin = tidyPinyin(clean(fields.pinyin));
  if (pinyin === null) {
    return { problem: t('check.notPinyin', { pinyin: clean(fields.pinyin), help: pinyinHelp() }), reason: 'notPinyin' };
  }
  const definition = clean(fields.definition);
  if (definition === '') {
    return { problem: t('check.meaningMissing'), reason: 'meaningMissing' };
  }

  const word = { simplified, traditional, pinyin, definition };
  if (clean(fields.pinyinTaiwan) !== '') {
    const pinyinTaiwan = tidyPinyin(clean(fields.pinyinTaiwan));
    if (pinyinTaiwan === null) {
      return { problem: t('check.taiwanNotPinyin', { help: pinyinHelp() }), reason: 'taiwanNotPinyin' };
    }
    // Only kept if it really differs.
    if (pinyinTaiwan !== pinyin) {
      word.pinyinTaiwan = pinyinTaiwan;
    }
  }
  // Readings that are accepted on tone cards besides the listed one, such as
  // xing1qi5 for 星期. They are not part of the word's ID.
  if (clean(fields.pinyinAlso) !== '') {
    const pinyinAlso = tidyPinyin(clean(fields.pinyinAlso));
    if (pinyinAlso === null) {
      return { problem: t('check.alsoNotPinyin', { help: pinyinHelp() }), reason: 'alsoNotPinyin' };
    }
    const extra = pinyinAlso.split(', ').filter((reading) => !pinyin.split(', ').includes(reading));
    if (extra.length > 0) {
      word.pinyinAlso = extra.join(', ');
    }
  }
  // The word's own script, if it has one (see scriptFor).
  if (fields.cardScript === 'traditional' || fields.cardScript === 'simplified') {
    word.cardScript = fields.cardScript;
  }
  return { word };
}

// The script a word's cards are shown and written in: 'traditional' or
// 'simplified'.
//
// A word may have its own, `cardScript`, for a deck that mixes the two: mostly
// traditional, say, with a few words learned in simplified. It only counts
// while both scripts are being learned; otherwise, and for a word without
// one, the Script setting decides.
//
// settings: the current settings (see settings.js); `script` and
//           `bothScripts` are used
export function scriptFor(word, settings) {
  return settings.bothScripts && word.cardScript ? word.cardScript : settings.script;
}

// The note shown above a card whose word is in another script than the rest
// of the deck (see scriptFor), so that a simplified word among traditional
// ones is not taken for the traditional form: "simp. 简体" or "trad. 繁體".
// '' for every other word, and for one written the same in both scripts.
// `script`: the script the card shows, when it is not the word's own (a
// card in the other script, otherScript.js), which always has the note.
export function scriptFlagFor(word, settings, script = scriptFor(word, settings)) {
  const ownScript = script === scriptFor(word, settings);
  if ((ownScript && script === settings.script) || word.traditional === word.simplified) {
    return '';
  }
  return t(script === 'simplified' ? 'check.flagSimplified' : 'check.flagTraditional');
}

// ---- Reading a list of words ----

// Splits one line of a CSV file (comma-separated values) into its fields.
// A field that contains a comma is normally wrapped in double quotes, with a
// quote inside it written twice: "to see, to watch". Files that don't follow
// this exactly are common, so a quote that doesn't wrap a whole field is taken
// as an ordinary character.
export function splitCsvLine(line) {
  const fields = [];
  let rest = line;
  while (true) {
    // A wrapped field: a quote, then anything (with "" for a quote), then a
    // quote that is followed by a comma or the end of the line.
    const wrapped = rest.match(/^\s*"((?:[^"]|"")*)"\s*(,|$)/);
    if (wrapped) {
      fields.push(wrapped[1].replace(/""/g, '"'));
      rest = rest.slice(wrapped[0].length);
      if (wrapped[2] === '') {
        break;
      }
      continue;
    }
    const comma = rest.indexOf(',');
    if (comma === -1) {
      fields.push(rest);
      break;
    }
    fields.push(rest.slice(0, comma));
    rest = rest.slice(comma + 1);
  }
  return fields;
}

// Sorts the fields of one CSV line into a word's columns. This takes some
// care, because Skritter's CSV export does not wrap fields in quotes: a
// meaning with a comma in it, or two readings ("di4fang5, di4fang1"), arrive
// as extra fields. So: the first two fields are the characters; the pinyin is
// the third field plus any that follow it and are pinyin too; a last field
// that is pinyin is the Taiwan reading; everything in between is the meaning.
function columnsFromCsv(fields) {
  const isPinyin = (field) => tidyPinyin(field.trim()) !== null;
  const [simplified, traditional, firstReading, ...others] = fields;
  const readings = [firstReading];
  // The last field is never taken for pinyin here: something has to be left
  // over as the meaning.
  while (others.length > 1 && isPinyin(others[0])) {
    readings.push(others.shift());
  }
  let pinyinTaiwan;
  if (others.length > 1 && isPinyin(others[others.length - 1])) {
    pinyinTaiwan = others.pop();
  }
  return {
    simplified,
    traditional,
    pinyin: readings.join(','),
    definition: others.length > 0 ? others.join(',') : undefined,
    pinyinTaiwan,
  };
}


// Reads the text of a word list: one word per line, with the columns
// simplified, traditional, pinyin, meaning and optionally the Taiwan reading
// (see wordList.js). The columns may be separated by tabs (TSV) or by commas
// (CSV); a line with a tab in it is read as TSV. Unlike parseWordList in
// wordList.js, every line is checked, and lines that can't be used are
// reported. Spaces at either end of a line or a column don't matter.
//
// A line may also have a single column of characters: characters, pinyin,
// meaning. It is told apart by its second column being pinyin, or having no
// characters in it (characters and a meaning, the pinyin left out); a line
// of characters alone is one too. completeForms(characters, pinyin), if
// given, is then asked how the word is written in both scripts and returns
// { traditional, simplified }; without it both are taken to be the same.
//
// fillIn(characters, pinyin), if given, is asked for what a line leaves out
// (tester 4, 2026-10-21: a list of words one per line): with pinyin null,
// the word's usual reading and its meaning; with pinyin as written in the
// list, the meaning of the word read so, which also lets a reading with
// tone marks ("nǐ hǎo") be taken for the dictionary's. It returns
// { pinyin, definition, pinyinTaiwan } (pinyinTaiwan may be missing), or
// null if the dictionary doesn't have the word. A line that gives a meaning
// keeps it.
//
// scriptOrder(first, second), if given, is asked in which order a line's two
// columns of characters are, where they differ (須, 须): 'simplifiedFirst',
// 'traditionalFirst', or null if the dictionary can't tell (the owner,
// 2026-10-30: a TOCFL list had traditional first, and its words came out in
// simplified). If more lines are traditional first, the two columns of every
// line are swapped. The whole list is decided at once, since a few
// characters are another word's simplified form (乾, 干).
//
// A line may also be a sentence (looksLikeSentence and readSentenceFields
// in sentences.js; the owner, 2026-11-22). Its first differing character
// counts toward the order of the scripts as a word does (scriptOrder is
// asked about the two characters). sentenceForms(characters), if given, is
// asked how a sentence given in one script is written in both, and returns
// { traditional, simplified }; without it both are taken to be the same.
//
// Returns:
//   words:     the tidied words
//   sentences: [{ traditional, simplified, pinyin, definition, cloze }]
//              (cloze { traditional, simplified } or missing), for
//              sentenceRecord in sentences.js
//   problems:  [{ lineNumber, text, problem }] for the lines left out
//   swapped:   true if the columns were read traditional first
//   rows:      [{ kind, at }] for what was read, in the list's line order:
//              kind 'word' or 'sentence', `at` its place in `words` or
//              `sentences` (for showing a mixed list's first lines as they are)
export function readWordList(text, completeForms, fillIn, scriptOrder, sentenceForms) {
  const words = [];
  const sentences = [];
  const sentenceLines = [];
  const problems = [];
  const rows = [];
  const isPinyin = (field) => tidyPinyin(field.trim()) !== null;
  // Pinyin with tone marks ("nǐ hǎo"): not stored so, but told from a
  // meaning, for the dictionary to read (fillIn).
  const hasToneMarks = (field) => /^[a-zü\s'’-]*[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ][a-zü\s'’āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ-]*$/i.test(field.trim());
  const hasHan = (field) => /\p{Script=Han}/u.test(field);
  const missing = (field) => field === undefined || field.trim() === '';
  // First every line is split into its fields; the lines are read after the
  // order of the two scripts is known (scriptOrder).
  // Windows ends lines with \r\n; the \r is dropped along with other spaces.
  const lines = [];
  text.split('\n').forEach((rawLine, index) => {
    const line = rawLine.trim();
    if (line === '') {
      return;
    }
    const isTsv = line.includes('\t');
    let fields = isTsv ? line.split('\t') : splitCsvLine(line);
    // A sentence is read apart, after the order of the scripts is known.
    if (looksLikeSentence(fields[0].trim())) {
      const sentence = readSentenceFields(fields, isTsv, isPinyinWord);
      sentenceLines.push({ index, line, sentence });
      return;
    }
    // One column of characters: read it as if it were written out twice,
    // with an empty pinyin column where the second is a meaning.
    const oneScript = fields.length === 1 || isPinyin(fields[1]) || !hasHan(fields[1]);
    if (oneScript) {
      const second = fields[1] || '';
      fields =
        isPinyin(second) || hasToneMarks(second)
          ? [fields[0], ...fields]
          : [fields[0], fields[0], '', ...fields.slice(1)];
    }
    lines.push({ index, line, isTsv, fields, oneScript });
  });
  let swapped = false;
  if (scriptOrder) {
    const votes = { simplifiedFirst: 0, traditionalFirst: 0 };
    for (const { fields, oneScript } of lines) {
      const [first, second] = [fields[0].trim(), fields[1].trim()];
      const order = !oneScript && first !== second ? scriptOrder(first, second) : null;
      if (order) {
        votes[order] += 1;
      }
    }
    // A sentence in both scripts: its first character that differs (这, 這).
    for (const { sentence } of sentenceLines) {
      const [first, second] = [Array.from(sentence.first || ''), Array.from(sentence.second || '')];
      const at = sentence.second && first.length === second.length ? first.findIndex((char, i) => char !== second[i]) : -1;
      const order = at >= 0 ? scriptOrder(first[at], second[at]) : null;
      if (order) {
        votes[order] += 1;
      }
    }
    swapped = votes.traditionalFirst > votes.simplifiedFirst;
  }
  lines.forEach(({ index, line, isTsv, fields, oneScript }) => {
    if (swapped && !oneScript) {
      fields = [fields[1], fields[0], ...fields.slice(2)];
    }
    let columns;
    if (isTsv || fields.length <= 3) {
      const [simplified, traditional, pinyin, definition, pinyinTaiwan] = fields;
      columns = { simplified, traditional, pinyin, definition, pinyinTaiwan };
    } else {
      columns = columnsFromCsv(fields);
    }
    let notFound = false;
    if (fillIn && (missing(columns.pinyin) || !isPinyin(columns.pinyin) || missing(columns.definition))) {
      const written = missing(columns.pinyin) ? null : columns.pinyin.trim();
      const found = fillIn((columns.traditional || '').trim(), written);
      notFound = !found && hasHan(columns.traditional || '') && (written === null || missing(columns.definition));
      if (found) {
        // The dictionary's reading where the list's isn't numbered pinyin
        // (or isn't there); the list's own otherwise.
        if (written === null || !isPinyin(written)) {
          columns.pinyin = found.pinyin;
          columns.pinyinTaiwan = columns.pinyinTaiwan || found.pinyinTaiwan;
        }
        if (missing(columns.definition)) {
          columns.definition = found.definition;
        }
      }
    }
    // Four characters or more not in the dictionary may be a sentence
    // written without its punctuation: the problem says how to mark one.
    const maybeSentence = Array.from((columns.traditional || '').trim()).length >= 4;
    const result = notFound
      ? { problem: t(maybeSentence ? 'check.notInDictionaryMaybeSentence' : 'check.notInDictionaryList'), reason: 'notInDictionaryList' }
      : columns.definition === undefined
      ? { problem: t('check.columns'), reason: 'columns' }
      : checkWord(columns);
    if (result.word && oneScript && completeForms) {
      Object.assign(result.word, completeForms(result.word.traditional, result.word.pinyin));
    }
    if (result.word) {
      words.push(result.word);
      rows.push({ line: index, kind: 'word', at: words.length - 1 });
    } else {
      problems.push({ lineNumber: index + 1, text: line, problem: result.problem });
    }
  });
  for (const { index, line, sentence } of sentenceLines) {
    const read = readSentence(sentence, swapped, sentenceForms);
    if (read.sentence) {
      sentences.push(read.sentence);
      rows.push({ line: index, kind: 'sentence', at: sentences.length - 1 });
    } else {
      problems.push({ lineNumber: index + 1, text: line, problem: read.problem });
    }
  }
  problems.sort((a, b) => a.lineNumber - b.lineNumber);
  rows.sort((a, b) => a.line - b.line);
  return { words, sentences, problems, swapped, rows: rows.map(({ kind, at }) => ({ kind, at })) };
}

// Whether one word of a sentence's reading is pinyin (isSentenceReading in
// sentences.js): letters, tone marks or numbers that split into syllables.
export function isPinyinWord(word) {
  const typed = readTypedPinyin(word);
  return typed !== null && isSyllables(typed.letters);
}

// A sentence of a list, its fields sorted (readSentenceFields), made into
// what sentenceRecord takes, or { problem } (see readWordList).
function readSentence(fields, swapped, sentenceForms) {
  if (fields.reason) {
    return { problem: t(fields.reason === 'sentenceColumns' ? 'check.sentenceColumns' : 'check.sentenceMeaning') };
  }
  const { first, second, pinyin, definition, cloze } = fields;
  let forms;
  if (second) {
    forms = swapped ? { traditional: first, simplified: second } : { simplified: first, traditional: second };
  } else {
    forms = sentenceForms ? sentenceForms(first) : { traditional: first, simplified: first };
  }
  const sentence = { ...forms, pinyin, definition };
  if (cloze) {
    // The word may be given in either script; it is found in the other at
    // the same place (clozeInBoth).
    const own = ['simplified', 'traditional'].find((script) => forms[script].includes(cloze));
    if (!own) {
      return { problem: t('sentence.notInSentence', { cloze }) };
    }
    const other = own === 'simplified' ? 'traditional' : 'simplified';
    const both = clozeInBoth(forms[own], forms[other], cloze);
    sentence.cloze = { [own]: both.own, [other]: both.other };
  }
  return { sentence };
}

// ---- Ready-made lists ----

// Reads a ready-made word list (data/wordlists/, built by
// scripts/build-word-lists.js): one word per line with the columns level,
// simplified, traditional, pinyin and, for the few words the dictionary does
// not have, a meaning. Where a level is divided into groups of words, a
// sixth column has the word's group: its number within the level and its
// name ("03 Education 教育"). Lines starting with # are comments.
//
// Returns [{ level, simplified, traditional, pinyin, meaning, group }], in
// the file's order; meaning is '' where the dictionary is to supply it, and
// group is '' for a word in no group.
export function parseReadyList(text) {
  return text
    .split('\n')
    .filter((line) => line.trim() !== '' && !line.startsWith('#'))
    .map((line) => {
      const [level, simplified, traditional, pinyin, meaning = '', group = ''] = line.trim().split('\t');
      return { level, simplified, traditional, pinyin, meaning, group };
    });
}

// The levels of a ready-made list, in the list's order, with how many of
// each level's words are new.
//
// entries:  from parseReadyList
// existing: the word records already stored
//
// Returns [{ level, count, newCount }].
export function levelsOfReadyList(entries, existing) {
  const known = new Set(existing.map((word) => word.id));
  const levels = new Map();
  for (const entry of entries) {
    const tally = levels.get(entry.level) || { level: entry.level, count: 0, newCount: 0 };
    tally.count += 1;
    tally.newCount += known.has(entryId(entry)) ? 0 : 1;
    levels.set(entry.level, tally);
  }
  return [...levels.values()];
}

// The ID of the word or radical a line of a ready-made list becomes: a line
// with no reading is a radical of its own (see radicals.js).
export const entryId = (entry) => (entry.pinyin === '' ? radicalId(entry.traditional) : wordId(entry));

// The ID of the deck for one level of a ready-made list ('hsk-2025/1'), or,
// given a group as parseReadyList reads it ("03 Education 教育"), for that
// group inside the level: 'tocfl/1/03'. A word from the list carries the ID
// of its group, or of its level if it is in no group, in its `decks` field
// (see decks.js).
//
// The ID has the group's number and not its name, so that a group can be
// renamed without the decks people already have being left behind under the
// old name. (Moving words between groups, or renumbering, still changes
// which deck a word is in for those who add the list afterwards.)
export function listTag(listId, level, group = '') {
  return group === '' ? `${listId}/${level}` : `${listId}/${level}/${group.split(' ')[0]}`;
}

// The name of a group, from the group as parseReadyList reads it:
// "03 Education 教育" is "Education 教育".
export const groupName = (group) => group.slice(group.indexOf(' ') + 1);

// A word whose ID is about to change (its characters or pinyin were
// corrected) remembers the old one, so that another device's cards and
// reviews under the old ID can later be matched to it.
//
// word:    the corrected record, with its new ID
// oldWord: the record as stored
export function withFormerId(word, oldWord) {
  const formerIds = [...new Set([...(oldWord.formerIds || []), oldWord.id])].filter((id) => id !== word.id);
  return { ...word, formerIds };
}

// Works out which of `candidates` (tidied words) are new to the list.
//
// existing: the word records already stored
// now:      the time, as from Date.now()
//
// Returns:
//   toAdd:       complete records for the new words, queued after every
//                existing word, in the order given
//   alreadyHave: how many candidates were left out because the list (or an
//                earlier line) already has the same characters and pinyin
export function newWordRecords(candidates, existing, now) {
  const known = new Set(existing.map((word) => word.id));
  let order = existing.reduce((highest, word) => Math.max(highest, word.order), -1);
  const toAdd = [];
  let alreadyHave = 0;
  for (const word of candidates) {
    // A radical (radicals.js) comes with its ID; a word's is worked out.
    const id = word.id || wordId(word);
    if (known.has(id)) {
      alreadyHave += 1;
      continue;
    }
    known.add(id);
    order += 1;
    toAdd.push({ id, ...word, order, addedAt: now });
  }
  return { toAdd, alreadyHave };
}

// The words in the list that are written with the same characters as `word`,
// in either script. With the same pinyin too it would be the same word; with
// another reading it may be a different word (地方 dìfang and dìfāng) or the
// same one written down differently (péngyou and péngyǒu), which is worth
// pointing out before it is added.
export function wordsWithSameCharacters(word, words) {
  return words.filter(
    (other) => other.traditional === word.traditional || other.simplified === word.simplified,
  );
}

// A word's characters as shown in lists and messages: in the script being
// learned, or in both where they differ, the script of the word's cards first
// ("學習 · 学习").
//
// settings: the current settings; `script` and `bothScripts` are used
export function charactersShown(word, settings) {
  return scriptsShown(word, settings)
    .map((script) => word[script])
    .join(' · ');
}

// The scripts of what charactersShown shows, in its order: ['traditional'],
// or ['simplified', 'traditional']. The page needs them to mark each part
// with its language (lang.js).
export function scriptsShown(word, settings) {
  const script = scriptFor(word, settings);
  const other = script === 'traditional' ? 'simplified' : 'traditional';
  return settings.bothScripts && word[other] !== word[script] ? [script, other] : [script];
}

// The `order` that puts a word ahead of every other word, so that it is the
// next new word to be introduced.
export function orderForStudyingNext(words) {
  return words.reduce((lowest, word) => Math.min(lowest, word.order), 0) - 1;
}

// True if the word matches what was typed in the search box: part of its
// characters in either script, of its meaning, or of its pinyin written with
// tone marks, with tone numbers or with neither.
export function matchesSearch(word, search) {
  const wanted = search.trim().toLowerCase();
  if (wanted === '') {
    return true;
  }
  if (word.traditional.includes(wanted) || word.simplified.includes(wanted)) {
    return true;
  }
  // The meaning, at the start of one of its words: "ta" finds "table" but
  // not "station" (a tester typing pinyin got a list of words without "ta"
  // in them, 2026-10-14).
  const definition = word.definition.toLowerCase();
  for (let at = definition.indexOf(wanted); at !== -1; at = definition.indexOf(wanted, at + 1)) {
    if (at === 0 || !/[\p{L}\p{N}]/u.test(definition[at - 1])) {
      return true;
    }
  }
  // The readings, from the start of a syllable, running on into the next
  // ones if the search does ("shangba" finds shàngbān), with or without tone
  // numbers or tone marks.
  const typed = wanted.replace(/[\s']/g, '');
  const readings = [word.pinyin, word.pinyinTaiwan, ...(word.pinyinAlso || '').split(', ')].filter(Boolean);
  const ways = [
    (syllable) => syllable,
    (syllable) => syllable.replace(/[1-5]/, ''),
    (syllable) => syllable.replace(/[1-5]/, '').replace(/v/g, 'u'),
    (syllable) => formatPinyin(syllable),
  ];
  return readings.some((reading) => {
    const syllables = reading.toLowerCase().match(/[a-zv:]+[1-5]?/g) || [];
    return syllables.some((unused, start) =>
      ways.some((way) => syllables.slice(start).map(way).join('').startsWith(typed)),
    );
  });
}
