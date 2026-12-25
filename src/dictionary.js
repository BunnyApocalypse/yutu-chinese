// Looking words up in the dictionary, to fill in the fields when a word is
// added in the Decks tab.
//
// The dictionary is data/cedict/dictionary.tsv, made from CC-CEDICT by
// scripts/build-dictionary.js; the format is described there. It is a big
// file (about 117,000 entries), so the app only fetches it when a word is
// about to be added (see wordsPanel.js).
//
// Plain calculation: no page and no fetching, so it can be tested on its own.

// How much of an entry is proposed as the word's meaning (the "Dictionary
// meanings" setting):
//   'first':    the first meaning only
//   'everyday': every meaning except those marked as belonging to a
//               specialist field
//   'all':      every meaning, exactly as the dictionary has it
export const MEANING_DETAILS = ['first', 'everyday', 'all'];
export const DEFAULT_MEANING_DETAIL = 'everyday';

// The labels CC-CEDICT puts in front of a meaning that is only used in one
// field, as in "(math.) connection". Other labels, such as "(coll.)",
// "(literary)" or "(Tw)", say how or where a word is used, not that the
// meaning is a specialist one.
const SPECIALIST_FIELDS = new Set([
  // mathematics, computing and engineering
  'math.', 'geometry', 'statistics', 'computing', 'computer', 'computer networking',
  'cybersecurity', 'cryptography', 'electronics', 'electricity', 'electrical',
  'telecommunications', 'telephony', 'engineering', 'mechanics',
  // the sciences
  'physics', 'molecular physics', 'optics', 'nuclear energy', 'chemistry', 'biochemistry',
  'biology', 'microbiology', 'genetics', 'botany', 'zoology', 'ornithology', 'entomology',
  'astronomy', 'geology', 'mineralogy', 'seismology', 'meteorology',
  // medicine
  'medicine', 'med.', 'medical', 'TCM', 'Chinese medicine', 'anatomy', 'physiology',
  'pharmacology', 'pharm.', 'immunology', 'epidemiology', 'dentistry', 'dental', 'psychology',
  // language
  'linguistics', 'grammar', 'phonetics', 'Chinese phonetics', 'semantics',
  // law and money
  'law', 'legal', 'finance', 'economics', 'accounting', 'commerce', 'business', 'insurance',
  'stock market',
  // trades and industries
  'military', 'aviation', 'rocketry', 'railway', 'automotive', 'mining', 'metallurgy',
  'manufacturing', 'agriculture', 'horticulture', 'textiles', 'printing', 'typography',
  'typesetting', 'publishing', 'photography', 'architecture',
  // the arts
  'music', 'theater', 'Chinese opera', 'cinema', 'filmmaking', 'calligraphy',
  // religion and philosophy
  'philosophy', 'religion', 'Buddhism', 'Buddhist', 'Daoism', 'Taoism', 'Catholicism',
  'Protestantism', 'Christianity', 'Islam', 'mythology', 'Chinese mythology', 'folk religion',
  'Chinese folk religion',
  // sports and games
  'sports', 'sport', 'ball sports', 'baseball', 'basketball', 'soccer', 'golf', 'gymnastics',
  'athletics', 'table tennis', 'weightlifting', 'diving', 'angling', 'martial arts', 'mahjong',
  'Chinese chess', 'gambling', 'gaming', 'video gaming', 'ACG',
]);

// Whether a meaning starts with a specialist label. A meaning can have
// several labels, "(Tw) (computing) ...", and a label several fields,
// "(math., physics) ...".
function isSpecialist(meaning) {
  const labels = meaning.match(/^(\([^)]*\) )+/);
  if (!labels) {
    return false;
  }
  return [...labels[0].matchAll(/\(([^)]*)\)/g)].some((label) =>
    label[1].split(', ').some((field) => SPECIALIST_FIELDS.has(field)),
  );
}

// Prepares the dictionary's text for looking up. Returns a Map from a word's
// characters, traditional or simplified, to its lines in the file. The lines
// are only taken apart when a word is looked up (see lookUp), which keeps
// this quick and light for a file this size.
//
// preferredText (optional): data/cedict/preferred-forms.tsv. Where a word is
// written several ways in traditional (岁 is 歲 and the rare variant 嵗), the
// form named there is put first, so that the lookup of the other script
// (otherScriptForm) and every list of entries start with Taiwan's form. A
// form the dictionary lacks altogether (帳戶, where it has only 賬戶) is added
// as an entry of its own, a copy of the one it replaces.
export function readDictionary(text, preferredText = '') {
  const linesByWord = new Map();
  const note = (word, line) => {
    const lines = linesByWord.get(word);
    if (lines) {
      lines.push(line);
    } else {
      linesByWord.set(word, [line]);
    }
  };
  for (const line of text.split('\n')) {
    if (line === '' || line.startsWith('#')) {
      continue;
    }
    const firstTab = line.indexOf('\t');
    const secondTab = line.indexOf('\t', firstTab + 1);
    note(line.slice(0, firstTab), line);
    // The simplified column is empty where both scripts are the same.
    if (secondTab > firstTab + 1) {
      note(line.slice(firstTab + 1, secondTab), line);
    }
  }
  // Which entries were chosen there, for isTaiwanChoice: the first entry of
  // a word is otherwise only the file's order.
  linesByWord.taiwanChoices = new Set();
  putPreferredFirst(linesByWord, preferredText);
  return linesByWord;
}

// Whether an entry (from lookUp) is the form preferred-forms.tsv chose for
// its simplified form and reading (下面 for xià miàn, not 下麵). False for a
// word that file doesn't name, whatever its order.
export function isTaiwanChoice(dictionary, entry) {
  return Boolean(dictionary.taiwanChoices?.has(`${entry.traditional}|${entry.simplified}|${entry.pinyin}`));
}

// Moves the preferred form's line of each word to the front of its lists
// (see readDictionary).
function putPreferredFirst(linesByWord, preferredText) {
  for (const row of preferredText.split('\n')) {
    if (row === '' || row.startsWith('#')) {
      continue;
    }
    const [simplified, pinyin, traditional] = row.split('\t');
    const own = (linesByWord.get(simplified) || []).filter((line) => line.split('\t')[2] === pinyin);
    // The entry written this way, with the same simplified form. If there
    // is none, a copy of the first with this traditional form.
    const isIt = (line) => {
      const [lineTraditional, lineSimplified] = line.split('\t');
      return lineTraditional === traditional && (lineSimplified || lineTraditional) === simplified;
    };
    let chosen = own.find(isIt);
    if (!chosen) {
      if (own.length === 0) {
        continue;
      }
      const columns = own[0].split('\t');
      columns[0] = traditional;
      columns[1] = traditional === simplified ? '' : simplified;
      chosen = columns.join('\t');
    }
    linesByWord.taiwanChoices.add(`${traditional}|${simplified}|${pinyin}`);
    for (const word of new Set([simplified, traditional])) {
      const lines = (linesByWord.get(word) || []).filter((line) => line !== chosen);
      // The word's own lines first, but a name still comes after (lookUp sorts those).
      linesByWord.set(word, [chosen, ...lines]);
    }
  }
}

// The meaning proposed for the card, from an entry's list of meanings. It is
// only a proposal, to be edited.
//
// detail: one of MEANING_DETAILS
//
// For 聯絡, whose meanings are "to get in touch with", "to contact", "to stay
// in contact (with)", "liaison" and "(math.) connection":
//   'first':    "to get in touch with"
//   'everyday': "to get in touch with; to contact; to stay in contact (with); liaison"
//   'all':      the same with "; (math.) connection" at the end
export function proposeMeaning(meanings, detail = DEFAULT_MEANING_DETAIL) {
  if (detail === 'all') {
    return meanings.join('; ');
  }
  // A word that only has specialist meanings keeps them.
  const everyday = meanings.filter((meaning) => !isSpecialist(meaning));
  const kept = everyday.length > 0 ? everyday : meanings;
  return (detail === 'first' ? kept.slice(0, 1) : kept)
    // These labels are about grammar and style, and only clutter a card.
    .map((meaning) => meaning.replace(/^\((bound form|literary|coll\.|dialect)\) /, ''))
    .join('; ');
}

// True if a word's meaning is still the dictionary's: what the app proposed
// from one of `entries` (the dictionary's entries for the word's characters)
// under any "Dictionary meanings" setting, as readingFixes.js also tells
// them apart. False for a meaning the learner wrote or changed, one brought
// over from Anki or Skritter, and a list's own (the few words CC-CEDICT
// lacks). The word page says "Meanings from CC-CEDICT" only when true.
export function isDictionaryMeaning(definition, entries) {
  const meaning = (definition || '').trim();
  return (
    meaning !== '' &&
    entries.some((entry) => MEANING_DETAILS.some((detail) => proposeMeaning(entry.meanings, detail) === meaning))
  );
}

// Text ending where a radical's full form is named (meaningWithoutChinese):
// "side form of ", "top form of (", "Kangxi radical 145, ", "Kangxi radical 61 (".
// Only these: "erhua form of 一點" or "simplified form of …" would give the
// answer away.
const FULL_FORM_BEFORE = /(?:\b(?:side|top|bottom|left-radical) form of|\bKangxi radical \d+)[\s,(]*$/i;

// "[lājī]", "[le4 se4]": pinyin in square brackets, every word of it letters
// with or without a tone number, and at least one tone among them.
const TONE_MARK = /[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/i;
const isReading = (inside) => {
  const parts = inside.normalize('NFC').trim().split(/[\s,]+/);
  return parts.every((part) => /^[\p{L}:'’·-]+[1-5]?$/u.test(part)) && parts.some((part) => /[1-5]$/.test(part) || TONE_MARK.test(part));
};

// A meaning without the readings written in it, which would answer a pinyin
// or tone card (the owner, 2026-12-25: 垃圾, from an import, had "[lājī]
// trash/refuse/…/Taiwan pr. [le4 se4]"). A remark that is all about a
// reading ("Taiwan pr. [le4 se4]", "(also pr. [x] for this sense)") goes whole.
function withoutReadings(meaning) {
  // Each reading becomes a mark that no meaning has, so the patterns below
  // are simple.
  const MARK = '\u0001';
  const marked = meaning.replace(/\[([^[\]]+)\]/g, (bracket, inside) => (isReading(inside) ? MARK : bracket));
  if (!marked.includes(MARK)) {
    return meaning;
  }
  return marked
    .replace(/\([^()]*\bpr\.\s*\u0001[^()]*\)/g, '')
    .replace(/(?:^|[/;,])\s*(?:[\p{L}.]+\s+){0,3}pr\.\s*\u0001[^/;,()]*/gu, '')
    .replaceAll(MARK, '')
    .replace(/\(\s*\)/g, '')
    .replace(/\s+([,;)/])/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s/;,]+|[\s/;,]+$/g, '');
}

// A meaning as a card asks with it: without readings (withoutReadings) and
// without Chinese characters, which
// on a writing card can be taken for the answer (tester 4, 2026-10-21: 你's meaning,
// "you (informal, as opposed to courteous 您)", had them write 您; the
// owner's choice, 2026-10-22). Brackets holding only Chinese, such as
// "(CL:道)", go; Chinese anywhere else becomes "…" (or `gap`), so the
// sentence still reads: "you (informal, as opposed to courteous …)". The
// stored meaning is unchanged, and other cards show it whole.
//
// Except a radical's full form, named after "side form of" and the like or
// after "Kangxi radical 145": "clothing (side form of 衣)", "the left-radical
// form of Kangxi radical 145, 衣" (the owner, 2026-10-26: left out, nothing
// said which radical was asked, unless one knew their numbers). It is
// another character than the one written. Not every radical's Chinese: 匚's
// "occurring in 区, 医, 匹" shows its shape (the owner).
export function meaningWithoutChinese(storedMeaning, gap = '…') {
  // One that is nothing but a reading stays as it is.
  const meaning = withoutReadings(storedMeaning) || storedMeaning;
  // A run of characters, with the pinyin CC-CEDICT may give after it
  // ("個|个[ge4]") and the | between two forms.
  const chinese = /[\p{Script=Han}|·]+(?:\[[^\]]*\])?/gu;
  if (!/\p{Script=Han}/u.test(meaning)) {
    return meaning;
  }
  // True if the text just before names a full form.
  const namesFullForm = (before) => FULL_FORM_BEFORE.test(before);
  const cleaned = meaning
    .replace(/\(([^()]*)\)/g, (bracket, inside, offset, whole) =>
      !namesFullForm(whole.slice(0, offset)) && inside.replace(chinese, '').replace(/CL:|[\s,;:、，]/g, '') === '' ? '' : bracket,
    )
    .replace(chinese, (run, offset, whole) => (namesFullForm(whole.slice(0, offset)) ? run : gap))
    .replace(/\s+([,;)/])/g, '$1')
    .replace(/\(\s+/g, '(')
    .replace(/\s{2,}/g, ' ')
    .trim();
  // A meaning that was all Chinese (typed so by the learner) stays as it is.
  return /[\p{L}\p{N}]/u.test(cleaned) ? cleaned : meaning;
}

// Looks up a word by its characters in either script.
//
// dictionary: from readDictionary
//
// Returns a list of entries, empty if the word is not in the dictionary. A
// word with several readings has one entry for each:
//   { traditional, simplified, pinyin, meanings }
//   and pinyinTaiwan, if the dictionary notes a different Taiwan reading
// Names (pinyin with a capital, such as a surname) come last.
export function lookUp(dictionary, characters) {
  const entries = (dictionary.get(characters) || []).map(entryFromLine);
  // sort() keeps the file's order among entries that compare equal.
  return entries.sort((a, b) => Number(isName(a)) - Number(isName(b)));
}

// The longest word looked for when splitting text into words.
const LONGEST_WORD = 6;

// Splits text that has Chinese in it into words, so that each can be tapped:
// "Put 的 after it: 我们的老师." gives "Put ", 的, " after it: ", 我们,
// 的, 老师, ".". Where a run of characters goes on, the longest word the
// dictionary knows is taken from its start, then the next, and so on; a
// character that starts no word is a word of its own. This is how most
// simple word splitters work, and it is right nearly always for the short
// phrases in the learning notes.
//
// dictionary: from readDictionary
//
// Returns [{ text, word }]: the pieces in order, `word` true for Chinese.
export function splitIntoWords(dictionary, text) {
  const isHan = (char) => /\p{Script=Han}/u.test(char);
  const chars = Array.from(text);
  const pieces = [];
  let position = 0;
  while (position < chars.length) {
    if (!isHan(chars[position])) {
      let other = '';
      while (position < chars.length && !isHan(chars[position])) {
        other += chars[position];
        position += 1;
      }
      pieces.push({ text: other, word: false });
      continue;
    }
    let length = Math.min(LONGEST_WORD, chars.length - position);
    while (length > 1) {
      const candidate = chars.slice(position, position + length);
      if (candidate.every(isHan) && dictionary.has(candidate.join(''))) {
        break;
      }
      length -= 1;
    }
    pieces.push({ text: chars.slice(position, position + length).join(''), word: true });
    position += length;
  }
  return pieces;
}

// How a sentence written in one script is written in both (a sentence of a
// list with one column of characters, readWordList in words.js). It is split
// into words (splitIntoWords), and each word is written as the dictionary
// writes it in the other script. Where it is written several ways (发 is
// 發 fā and 髮 fà; 里 is 裡, 裏 and 里), choose(entries, word) picks the
// entry: in the app the one with the usual reading (likeliestEntry in
// dictionaryLoader.js), whose form the dictionary already puts Taiwan's
// first. A word the dictionary doesn't have, and anything not Chinese, stays
// as it is.
//
// The script the sentence is in is worked out: the one more of its words are
// written in only in that script (这 only in simplified, 這 only in
// traditional). `fallback` says which where none or as many are (我是).
//
// Returns { traditional, simplified }.
export function sentenceInBothScripts(dictionary, text, fallback, choose = (entries) => entries[0]) {
  const pieces = splitIntoWords(dictionary, text).map((piece) => ({
    ...piece,
    entries: piece.word ? lookUp(dictionary, piece.text) : [],
  }));
  let votes = 0; // above 0: simplified; below: traditional
  for (const { text: word, entries } of pieces) {
    const asSimplified = entries.some((entry) => entry.simplified === word);
    const asTraditional = entries.some((entry) => entry.traditional === word);
    votes += Number(asSimplified && !asTraditional) - Number(asTraditional && !asSimplified);
  }
  const script = votes > 0 ? 'simplified' : votes < 0 ? 'traditional' : fallback;
  const other = script === 'traditional' ? 'simplified' : 'traditional';
  const otherForm = pieces
    .map(({ text: word, entries }) => {
      const written = entries.filter((entry) => entry[script] === word);
      return written.length > 0 ? choose(written, word)[other] : word;
    })
    .join('');
  return { [script]: text, [other]: otherForm };
}

// Takes one line of the file apart into an entry (see lookUp).
function entryFromLine(line) {
  const [traditional, simplified, pinyin, meanings, pinyinTaiwan] = line.split('\t');
  const entry = {
    traditional,
    simplified: simplified || traditional,
    pinyin,
    meanings: meanings.split('/'),
  };
  if (pinyinTaiwan) {
    entry.pinyinTaiwan = pinyinTaiwan;
  }
  return entry;
}

const isName = (entry) => /^[A-Z]/.test(entry.pinyin);

// ---------------------------------------------------------------------------
// Looking a word up by its pinyin, for a learner without a Chinese keyboard
// (2026-10-15: a beginner in testing could not add a word at all).

const TONE_MARKS = {
  ā: ['a', 1], á: ['a', 2], ǎ: ['a', 3], à: ['a', 4],
  ē: ['e', 1], é: ['e', 2], ě: ['e', 3], è: ['e', 4],
  ī: ['i', 1], í: ['i', 2], ǐ: ['i', 3], ì: ['i', 4],
  ō: ['o', 1], ó: ['o', 2], ǒ: ['o', 3], ò: ['o', 4],
  ū: ['u', 1], ú: ['u', 2], ǔ: ['u', 3], ù: ['u', 4],
  ǖ: ['v', 1], ǘ: ['v', 2], ǚ: ['v', 3], ǜ: ['v', 4],
};

// Reads pinyin as a learner types it: "nihao", "ni hao", "ni3hao3", "nǐhǎo",
// "lv4", "lü4", "lu:4", with tones on some syllables or none.
//
// Returns { letters, tones }, or null if the text is not pinyin (it has
// characters in it, or anything else but letters, tones and separators):
//   letters: the letters alone, in lowercase, with v for ü ("nihao")
//   tones:   [{ at, tone }], one for each tone typed: `at` is the position
//            in `letters` of a letter of the syllable the tone belongs to
//            (the last one for a tone number, the vowel for a tone mark),
//            since without the dictionary nobody can tell where a syllable
//            of "xian" ends. A neutral tone may be typed as 5 or 0.
export function readTypedPinyin(text) {
  let letters = '';
  const tones = [];
  for (const char of text.toLowerCase().replace(/u:/g, 'v')) {
    if (/[a-z]/.test(char)) {
      letters += char;
    } else if (char === 'ü') {
      letters += 'v';
    } else if (TONE_MARKS[char]) {
      letters += TONE_MARKS[char][0];
      tones.push({ at: letters.length - 1, tone: TONE_MARKS[char][1] });
    } else if (/[0-5]/.test(char) && letters !== '') {
      tones.push({ at: letters.length - 1, tone: Number(char) || 5 });
    } else if (!/[\s'’-]/.test(char)) {
      return null;
    }
  }
  return letters === '' ? null : { letters, tones };
}

// A reading as stored ("xi1'an1") taken apart: its letters ("xian") and
// where each syllable lies in them, with its tone.
function syllablesOf(pinyin) {
  let letters = '';
  const syllables = [];
  for (const [, syllable, tone] of pinyin.toLowerCase().matchAll(/([a-z]+)([1-5])/g)) {
    syllables.push({ start: letters.length, end: letters.length + syllable.length, tone: Number(tone) });
    letters += syllable;
  }
  return { letters, syllables };
}

// Whether a reading has every tone that was typed, each in its syllable
// (or, with `fullForNeutral`, a neutral tone where a full one was typed).
function hasTones(pinyin, tones, fullForNeutral) {
  const { syllables } = syllablesOf(pinyin);
  return tones.every(({ at, tone }) =>
    syllables.some(
      (syllable) =>
        syllable.start <= at && at < syllable.end && (syllable.tone === tone || (fullForNeutral && syllable.tone === 5)),
    ),
  );
}

// Whether a dictionary entry (from lookUp) is read as `typed` (from
// readTypedPinyin) says: the same letters, and every tone given, in its
// mainland or its Taiwan reading. A tone left out matches any: "pengyou"
// and "péngyou" both read 朋友 péngyou.
//
// fullForNeutral: a full tone given also matches a neutral one, as a
// Taiwan textbook writes them: "duìbùqǐ" reads 對不起 duìbuqǐ (the
// Anki import, for a note that matches no entry otherwise)
export function readsAs(entry, typed, { fullForNeutral = false } = {}) {
  return [entry.pinyin, entry.pinyinTaiwan].some(
    (pinyin) =>
      pinyin && syllablesOf(pinyin).letters === typed.letters && hasTones(pinyin, typed.tones, fullForNeutral),
  );
}

// The dictionary's lines by their letters without tones, made the first time
// a word is looked up by its pinyin (which a learner who types characters
// never does), and kept with the dictionary.
//   keys:      every set of letters, sorted, to find those beginning with
//              what is typed quickly
//   byLetters: Map from letters to [{ line, order }], `order` being the
//              line's place in the file
const pinyinIndexes = new WeakMap();
function pinyinIndex(dictionary) {
  if (!pinyinIndexes.has(dictionary)) {
    const byLetters = new Map();
    // readDictionary files each line under both its forms; once is enough.
    const lines = new Set();
    for (const linesOfWord of dictionary.values()) {
      for (const line of linesOfWord) {
        lines.add(line);
      }
    }
    let order = 0;
    for (const line of lines) {
      const start = line.indexOf('\t', line.indexOf('\t') + 1) + 1;
      const letters = line
        .slice(start, line.indexOf('\t', start))
        .toLowerCase()
        .replace(/[1-5']/g, '');
      const sameLetters = byLetters.get(letters);
      if (sameLetters) {
        sameLetters.push({ line, order });
      } else {
        byLetters.set(letters, [{ line, order }]);
      }
      order += 1;
    }
    pinyinIndexes.set(dictionary, { keys: [...byLetters.keys()].sort(), byLetters });
  }
  return pinyinIndexes.get(dictionary);
}

// What the ready-made lists say of how common a word is, made once for a
// set of lists (see lookUpByPinyin) and kept with it.
//   rank:  Map from a word's ID (`traditional|pinyin`) to its place in the
//          lists, the first list's words first
//   count: Map from a character, in either script, to how many listed
//          words have it
const listFacts = new WeakMap();
function factsOf(listed) {
  if (!listFacts.has(listed)) {
    const rank = new Map();
    const count = new Map();
    for (const word of listed) {
      const id = `${word.traditional}|${word.pinyin}`;
      if (word.pinyin === '' || rank.has(id)) {
        continue;
      }
      rank.set(id, rank.size);
      for (const char of new Set([...word.traditional, ...word.simplified])) {
        count.set(char, (count.get(char) || 0) + 1);
      }
    }
    listFacts.set(listed, { rank, count });
  }
  return listFacts.get(listed);
}

// Prefix matches only from this many letters on: one letter begins ten
// thousand words, which is slow on a phone and helps nobody.
const MIN_LETTERS_FOR_BEGINNINGS = 2;

// Looks a word up by its pinyin, as typed (see readTypedPinyin).
//
// dictionary: from readDictionary
// listed:     the words of the ready-made lists, the list whose order counts
//             most first: [{ traditional, simplified, pinyin }]. The same
//             array each time, so what is worked out from it is kept.
//
// Returns the entries (as from lookUp) read that way, the likeliest first:
//   - words read exactly as typed, then words whose reading only begins
//     that way ("zhongg" finds 中國 before the word is typed out);
//   - where tones were typed, only words with those tones, unless none has
//     them (a learner may have the tone wrong);
//   - in each of those, words of the lists first, in the lists' order (是
//     before 柿 for "shi4");
//   - then names (a capital in the reading: 石 Shí the surname; a listed
//     one, such as 中國 Zhōngguó, keeps its place in the lists);
//   - then variants: a word in no list with the same reading and meanings as
//     one that comes before it (丗 for 世). CC-CEDICT's "variant of" entries
//     were given the meanings of the word they point to when the dictionary
//     was built (scripts/build-dictionary.js), which is how they are told. A
//     listed word is never one, so 辭典 (TOCFL) stays beside 詞典.
//   - the other words by their rarest character, those whose characters
//     are in many listed words first (义, in 意义 and 主义, before 㑊, in
//     none); then shorter first; then in the file's order.
// Empty if the text is not pinyin or nothing is read that way.
export function lookUpByPinyin(dictionary, text, listed = []) {
  const typed = readTypedPinyin(text);
  if (!typed) {
    return [];
  }
  const { keys, byLetters } = pinyinIndex(dictionary);
  const { rank, count } = factsOf(listed);
  // The first key that is not before the letters typed (a binary search):
  // the keys beginning with them follow it.
  let low = 0;
  let high = keys.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (keys[middle] < typed.letters) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }
  const beginnings = typed.letters.length >= MIN_LETTERS_FOR_BEGINNINGS;
  let found = [];
  for (let i = low; i < keys.length && keys[i].startsWith(typed.letters); i += 1) {
    const exact = keys[i] === typed.letters;
    if (!exact && !beginnings) {
      break;
    }
    for (const { line, order } of byLetters.get(keys[i])) {
      const entry = entryFromLine(line);
      found.push({
        entry,
        exact,
        order,
        rank: rank.get(`${entry.traditional}|${entry.pinyin}`) ?? Infinity,
        rarest: Math.min(...[...entry.traditional].map((char) => count.get(char) || 0)),
      });
    }
  }
  if (typed.tones.length > 0) {
    const withTones = found.filter(({ entry }) => hasTones(entry.pinyin, typed.tones));
    if (withTones.length > 0) {
      found = withTones;
    }
  }
  markVariants(found);
  return found
    .sort(
      (a, b) =>
        Number(b.exact) - Number(a.exact) ||
        a.rank - b.rank ||
        Number(isName(a.entry)) - Number(isName(b.entry)) ||
        Number(a.variant) - Number(b.variant) ||
        b.rarest - a.rarest ||
        a.entry.traditional.length - b.entry.traditional.length ||
        a.order - b.order,
    )
    .map(({ entry }) => entry);
}

// Looks a word up by letters typed, which may be pinyin or English: the
// add form's box (addWordForm.js) and the Words tab's search. Each word
// once, in this order:
//   - words read exactly as typed (lookUpByPinyin);
//   - words with that meaning (lookUpByMeaning);
//   - words whose reading only begins as typed. They come after the
//     meanings since English typed often begins a reading: "piano" begins
//     pián'ǒu, and those words buried 鋼琴 (2026-10-18).
// listed: as for lookUpByPinyin.
export function lookUpByLetters(dictionary, text, listed = []) {
  const typed = readTypedPinyin(text);
  const readings = lookUpByPinyin(dictionary, text, listed);
  // The letters of a reading as the index has them (pinyinIndex).
  const isExact = (entry) => typed && entry.pinyin.toLowerCase().replace(/[1-5']/g, '') === typed.letters;
  const seen = new Set();
  return [
    ...readings.filter(isExact),
    ...lookUpByMeaning(dictionary, text, listed),
    ...readings.filter((entry) => !isExact(entry)),
  ].filter((entry) => {
    const id = `${entry.traditional}|${entry.pinyin}`;
    const fresh = !seen.has(id);
    seen.add(id);
    return fresh;
  });
}

// Marks the variants among words found (`variant` on each item): the first
// word of each reading and meanings, listed words first, is the word; any
// other not in a list is a variant (see lookUpByPinyin).
function markVariants(found) {
  const byListThenFile = [...found].sort((a, b) => a.rank - b.rank || a.order - b.order);
  const seen = new Set();
  for (const item of byListThenFile) {
    const said = `${item.entry.pinyin}\t${item.entry.meanings.join('/')}`;
    item.variant = seen.has(said) && item.rank === Infinity;
    seen.add(said);
  }
}

// Looks words up by characters typed (the Words tab, 2026-10-15): the words
// written that way (as lookUp), then the longer words that begin that way
// (老 finds 老師), those of the ready-made lists first in the lists' order,
// then shorter first, then in the file's order.
//
// dictionary: from readDictionary
// listed:     the words of the ready-made lists, as for lookUpByPinyin
export function lookUpByCharacters(dictionary, text, listed = []) {
  const { rank } = factsOf(listed);
  const exact = lookUp(dictionary, text);
  // readDictionary files each line under both its forms; once is enough.
  const lines = new Set();
  for (const [characters, linesOfWord] of dictionary) {
    if (characters.length > text.length && characters.startsWith(text)) {
      for (const line of linesOfWord) {
        lines.add(line);
      }
    }
  }
  const longer = [...lines]
    .map((line, order) => {
      const entry = entryFromLine(line);
      return { entry, order, rank: rank.get(`${entry.traditional}|${entry.pinyin}`) ?? Infinity };
    })
    .sort(
      (a, b) =>
        a.rank - b.rank ||
        Number(isName(a.entry)) - Number(isName(b.entry)) ||
        a.entry.traditional.length - b.entry.traditional.length ||
        a.order - b.order,
    )
    .map(({ entry }) => entry);
  return [...exact, ...longer];
}

// Every line of the dictionary once, with its meanings in small letters, for
// looking words up by meaning. Made the first time it is needed, and kept
// with the dictionary (about 0.1 s on the PC).
const meaningIndexes = new WeakMap();
function meaningIndex(dictionary) {
  if (!meaningIndexes.has(dictionary)) {
    const lines = new Set();
    for (const linesOfWord of dictionary.values()) {
      for (const line of linesOfWord) {
        lines.add(line);
      }
    }
    // The meanings are the fourth column.
    const index = [...lines].map((line, order) => {
      const [, , , meanings] = line.split('\t');
      return { line, order, meanings: meanings.toLowerCase() };
    });
    meaningIndexes.set(dictionary, index);
  }
  return meaningIndexes.get(dictionary);
}

// Looking up by meaning starts from this many letters: fewer find tens of
// thousands of words ("te" is in 30,000), which helps nobody.
export const MIN_LETTERS_FOR_MEANING = 3;

// What a meaning is reduced to before it is compared with what was typed:
// labels such as "(coll.)" and a leading "to", "a" or "the" are left out, so
// that "teacher" is the whole of "(honorific) teacher" and "eat" of "to eat".
const bareMeaning = (meaning) =>
  meaning
    .replace(/\([^)]*\)/g, ' ')
    .replace(/^\s*(to|a|an|the)\s+/, '')
    .replace(/\s+/g, ' ')
    .trim();

// Looks words up by their English meaning (the Words tab, 2026-10-15).
//
// dictionary: from readDictionary
// text:       what was typed, such as "teacher" or "to eat"
// listed:     the words of the ready-made lists, as for lookUpByPinyin
//
// A word is found if one of its meanings has the text at the start of a word
// ("teach" finds "teacher", "each" does not). The likeliest first:
//   - words with a meaning that is the text and nothing else (老師 for
//     "teacher"; one of a meaning's glosses counts, as "to eat" in "to eat;
//     to consume"), then those with it as a whole word ("head teacher"), then
//     those where it only begins a word ("teachers' college");
//   - in each of those, words of the lists first, in the lists' order; then
//     names; then variants; then words where it is in an earlier meaning;
//     then by their rarest character, shorter words and the file's order, as
//     for lookUpByPinyin.
// Empty with fewer than MIN_LETTERS_FOR_MEANING letters.
export function lookUpByMeaning(dictionary, text, listed = []) {
  const wanted = bareMeaning(text.toLowerCase());
  if (wanted.replace(/[^a-z]/g, '').length < MIN_LETTERS_FOR_MEANING) {
    return [];
  }
  const escaped = wanted.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const atWordStart = new RegExp(`(^|[^a-z])${escaped}`);
  const asWholeWord = new RegExp(`(^|[^a-z])${escaped}($|[^a-z])`);
  const { rank, count } = factsOf(listed);
  const found = [];
  for (const { line, order, meanings } of meaningIndex(dictionary)) {
    // A quick look at all its meanings at once, before each is looked at.
    if (!atWordStart.test(meanings)) {
      continue;
    }
    let best = null; // { match, place }: 0 the whole meaning, 1 a whole word, 2 the start of a word
    meanings.split('/').forEach((meaning, place) => {
      // A meaning can hold several glosses: "to eat; to consume".
      const whole = meaning.split(';').some((gloss) => bareMeaning(gloss) === wanted);
      const match = whole ? 0 : asWholeWord.test(meaning) ? 1 : atWordStart.test(meaning) ? 2 : null;
      if (match !== null && (!best || match < best.match)) {
        best = { match, place };
      }
    });
    if (!best) {
      continue;
    }
    const entry = entryFromLine(line);
    found.push({
      entry,
      order,
      match: best.match,
      place: best.place,
      rank: rank.get(`${entry.traditional}|${entry.pinyin}`) ?? Infinity,
      rarest: Math.min(...[...entry.traditional].map((char) => count.get(char) || 0)),
    });
  }
  markVariants(found);
  return found
    .sort(
      (a, b) =>
        a.match - b.match ||
        a.rank - b.rank ||
        Number(isName(a.entry)) - Number(isName(b.entry)) ||
        Number(a.variant) - Number(b.variant) ||
        a.place - b.place ||
        b.rarest - a.rarest ||
        a.entry.traditional.length - b.entry.traditional.length ||
        a.order - b.order,
    )
    .map(({ entry }) => entry);
}

// How a word is written in the other script, for someone who only types one.
//
// entries:    dictionary entries to look in (from lookUp)
// script:     'traditional' or 'simplified': the script `characters` is in
// characters: the word as typed
// pinyin:     its reading, tidied
//
// Several words can be written alike in one script and differently in the
// other (发 is both 發 fā and 髮 fà), so the entry with the same reading is
// used; failing that, the dictionary's answer if all its entries agree.
// Returns `characters` itself if the dictionary cannot tell.
export function otherScriptForm(entries, script, characters, pinyin) {
  const other = script === 'traditional' ? 'simplified' : 'traditional';
  const written = entries.filter((entry) => entry[script] === characters);
  const sameReading = written.find((entry) => entry.pinyin === pinyin);
  if (sameReading) {
    return sameReading[other];
  }
  const forms = new Set(written.map((entry) => entry[other]));
  return forms.size === 1 ? [...forms][0] : characters;
}
