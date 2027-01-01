// Learning notes: a short note and an example sentence for a word, from the
// files in data/notes/ (see the README there). Plain calculation, no page.

// Reads a notes file: one word per line with tabs between the columns
//   simplified, pinyin, note (its Chinese in simplified), example
//   (simplified), example (traditional), example pinyin (tone marks, a space
//   between words), example in English, how the note was checked (see
//   below; often empty), and the note with its Chinese in traditional
//   (Taiwan's forms; the owner, 2026-10-29: shown to a learner of
//   traditional; scripts/convert-notes.js)
//
// A file of notes about parts of characters (the radicals) has the part in
// the first column, nothing in the second, and no example sentence: such a
// note is found by the character alone.
//
// The eighth column says how the note was checked, as words with a space
// between them: "native", a native speaker of Chinese read the note and its
// sentence (the owner, 2026-10-21); "sources", every fact the note gives
// about its characters was found in the sources (the owner, 2026-10-25).
// data/notes/README.md says more.
//
// Returns a Map from "simplified pinyin" (pinyin as stored, with tone
// numbers) to { note, example, checks }, where note is { simplified,
// traditional }, example { simplified, traditional, pinyin, english } or
// null, and checks a list of those words (often empty). A line without the
// traditional note uses the simplified one for both.
export function parseNotes(text) {
  const notes = new Map();
  for (const line of text.split('\n')) {
    if (line.trim() === '' || line.startsWith('#')) {
      continue;
    }
    const [simplified, pinyin, note, exampleSimplified, exampleTraditional, examplePinyin, english, checks = '', noteTraditional] = line.split('\t');
    notes.set(`${simplified} ${pinyin}`, {
      note: { simplified: note, traditional: noteTraditional || note },
      // A note about a part of a character (see below) has no sentence.
      example: exampleSimplified
        ? { simplified: exampleSimplified, traditional: exampleTraditional, pinyin: examplePinyin, english }
        : null,
      checks: checks.split(/\s+/).filter(Boolean),
    });
  }
  return notes;
}

// Words that are found under another word's note but are a different word,
// as word IDs (traditional|pinyin). A note is found by the simplified form
// and reading, so 下麵 "to boil noodles" got the note of 下面 "below"
// (the owner, 2026-12-12: kept by hand, not guessed). Two ways of writing
// one word (這裡/這裏, 了解/瞭解) are not here: they share the note. Nor is a
// word whose note already explains it (面's note explains 麵, 表's 錶, 系's
// 係 and 繫). Drafted from the dictionary's words with the same simplified
// form and reading but no meaning in common, each note read.
const NOT_THE_NOTED_WORD = new Set([
  '下麵|xia4mian4', // to boil noodles; the note is 下面 below
  '曆年|li4nian2', // calendar year; 歷年 over the years
  '麵子|mian4zi5', // powder; 面子 face
  '機製|ji1zhi4', // machine-made; 機制 mechanism
  '臺風|tai2feng1', // stage presence; 颱風 typhoon
  '里|li3', // li, neighborhood; 裡 inside
  '后|hou4', // empress; 後 behind
  '干|gan1', // to concern; 乾 dry
  '云|yun2', // to say; 雲 cloud
  '松|song1', // pine; 鬆 loose
  '劃|hua2', // to cut; 划 to row
  '注|zhu4', // to pour, to focus; 註 a note
  '制|zhi4', // system, to control; 製 to make
  '采|cai3', // color, looks; 採 to pick
  '胡|hu2', // reckless, non-Han; 鬍 beard
  '涂|tu2', // road; 塗 to apply
  '余|yu2', // I (literary); 餘 left over
  '遊|you2', // to tour; 游 to swim
  '鍾|zhong1', // cup, to concentrate; 鐘 bell, clock
  '弔|diao4', // to condole; 吊 to hang
  '鬚|xu1', // beard; 須 must
  '濛|meng2', // drizzle; 蒙 to cover
  '矇|meng2', // blind; 蒙 to cover
  '伙|huo3', // meals; 夥 group
  '彙|hui4', // class, collection; 匯 to remit
  '穫|huo4', // to harvest; 獲 to obtain
  '丑|chou3', // clown; 醜 ugly
  '颱|tai2', // typhoon; 台 machines, platform
  '檯|tai2', // desk, counter; 台 machines, platform
  '咸|xian2', // all; 鹹 salty
  '襬|bai3', // hem; 擺 to put
]);

// The note for a word record, or null: the one for the word in this
// reading, else one for its characters whatever the reading (a part of a
// character). None for a word in NOT_THE_NOTED_WORD.
export function noteFor(notes, word) {
  if (word.traditional && NOT_THE_NOTED_WORD.has(`${word.traditional}|${word.pinyin}`)) {
    return null;
  }
  return notes.get(`${word.simplified} ${word.pinyin}`) || notes.get(`${word.simplified} `) || null;
}

const VOWELS = 'aeiouüāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ';
const isHan = (char) => /\p{Script=Han}/u.test(char);

// How many syllables a word of pinyin with tone marks has: "xuésheng" has
// two. Each run of vowels is one syllable; an apostrophe ends a run (nǚ'ér).
function syllableCount(pinyinWord) {
  let count = 0;
  let inVowels = false;
  for (const letter of pinyinWord.toLowerCase()) {
    const vowel = VOWELS.includes(letter);
    if (vowel && !inVowels) {
      count += 1;
    }
    inVowels = vowel;
  }
  return count;
}

// Splits an example sentence into its words and what lies between them,
// going by its pinyin, which has a space between words: 我们是同学。 with
// "Wǒmen shì tóngxué." is 我们 / 是 / 同学 / 。 This is what lets each word
// of a sentence be tapped.
//
// Returns [{ text, pinyin }]: the pieces in order. `pinyin` is the word's
// reading with tone marks, or null for punctuation. If the pinyin does not
// fit the sentence, every character is a piece of its own, with no pinyin.
export function sentenceWords(sentence, pinyin) {
  const chars = Array.from(sentence);
  // The pinyin's words, without the punctuation attached to them.
  const readings = pinyin
    .replaceAll('’', "'") // the typographic one, as in xīngqī’èr
    .split(/\s+/)
    .map((word) => word.replace(/[^\p{L}']/gu, ''))
    .filter(Boolean);
  const pieces = [];
  let position = 0;
  const takeOthers = () => {
    let text = '';
    while (position < chars.length && !isHan(chars[position])) {
      text += chars[position];
      position += 1;
    }
    if (text) {
      pieces.push({ text, pinyin: null });
    }
  };
  for (const reading of readings) {
    takeOthers();
    let left = syllableCount(reading);
    let text = '';
    while (left > 0 && position < chars.length && isHan(chars[position])) {
      text += chars[position];
      position += 1;
      left -= 1;
    }
    // An r at the end of a syllable is written with a character of its own
    // (这儿 zhèr): it belongs to the word.
    if (/r$/i.test(reading) && (chars[position] === '儿' || chars[position] === '兒')) {
      text += chars[position];
      position += 1;
    }
    if (left > 0) {
      position = -1;
      break;
    }
    pieces.push({ text, pinyin: reading });
  }
  if (position >= 0) {
    takeOthers();
  }
  if (position !== chars.length) {
    return chars.map((char) => ({ text: char, pinyin: null }));
  }
  return pieces;
}
