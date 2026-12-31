// Working out how a word is to be spoken. Plain calculation, no page and no
// sound; speech.js does the playing.
//
// A sentence is spoken only from a recording of it (sentenceRecording below).
// A word has several ways, tried in this order:
//   1. The native speaker's recording of the word in this reading
//      (data/audio-yutu/words).
//   2. A single character: her recording of its syllable, perhaps read as
//      another character (为 wèi for 味).
//   3. audio-cmn's recording of the word (data/audio-cmn/words). They are
//      named by the word's characters, so a recording speaks the word's
//      usual (mainland) reading, whatever the card says.
//   4. Recordings of its syllables, one after another: hers if she has read
//      them all, otherwise audio-cmn's, so that the voice doesn't change
//      within a word (except where audio-cmn's syllable is faulty and hers
//      stands in for it, scripts/copy-audio.js). This speaks exactly the
//      reading asked for, a Taiwan reading included, and needs every
//      syllable to have a recording; few neutral-tone syllables have one.
//   5. The device's own voice reading the characters, where the device has a
//      Chinese voice. It cannot be told the reading.

import { splitSyllables } from './tones.js';

// The name of a word's recording, without ".mp3": its characters' Unicode
// numbers in hexadecimal, joined by hyphens. The same function is in
// scripts/copy-audio.js; the two must agree.
export const wordFileName = (word) =>
  Array.from(word, (char) => char.codePointAt(0).toString(16)).join('-');

// A recording of a word in one reading (our own, data/audio-yutu/words):
// listed in index.json's `readings` as "说话|shuo1hua4" and named like
// 8bf4-8bdd_shuo1hua4.mp3. The pinyin is compared in small letters, so
// "Xing1qi1tian1" and "xing1qi1tian1" are one. The same functions are used
// by scripts/copy-audio.js.
export const readingKey = (simplified, pinyin) => `${simplified}|${pinyin.toLowerCase()}`;
export const readingFileName = (simplified, pinyin) => `${wordFileName(simplified)}_${pinyin.toLowerCase()}`;

// A sentence read by the native speaker (data/audio-yutu/sentences, named
// by the sentence): known by its simplified characters with punctuation and
// spaces left out, so 孩子们都在说话。 and 孩子们都在说话 are one, whether it
// is shown as a word's example or is a sentence card of its own. Listed in
// index.json's `sentences` by this key; the file is p/<wordFileName(key)>.
// The same function is used by scripts/copy-audio.js.
export const sentenceKey = (simplified) => simplified.replace(/[\p{P}\p{S}\s]/gu, '');
export const sentenceFileName = (simplified) => `p/${wordFileName(sentenceKey(simplified))}`;

// The file of a sentence's recording ("p/5b69-…"), or null if it has none.
// index: as for planSpeech
export function sentenceRecording(simplified, index) {
  return index.sentences?.has(sentenceKey(simplified)) ? sentenceFileName(simplified) : null;
}

const toneOf = (syllable) => Number(syllable.at(-1));
const withTone = (syllable, tone) => syllable.slice(0, -1) + tone;

const NUMBERS = '一二三四五六七八九十零〇';

// The syllables as they are spoken, from the syllables as dictionaries list
// them: Mandarin changes a few tones depending on the tone that follows
// ("tone sandhi"), and dictionaries, like this app's word lists, write the
// tone before the change.
//   - A third tone before another third tone is spoken as a second:
//     nǐ hǎo is said ní hǎo.
//   - 不 (bù) before a fourth tone is spoken bú: bú shì.
//   - 一 (yī) before a fourth tone is spoken yí, before any other tone yì:
//     yí gè, yì tiān. Not where it is a number being read out (第一, 一九九八).
//
// chars:     the word's characters, or null if they do not line up with the
//            syllables one to one (then only the first rule is applied)
// syllables: as splitSyllables gives them, e.g. ['ni3', 'hao3']
export function spokenSyllables(chars, syllables) {
  return syllables.map((syllable, index) => {
    const next = syllables[index + 1];
    if (!next) {
      return syllable;
    }
    const char = chars ? chars[index] : null;
    if (char === '不' && syllable === 'bu4' && toneOf(next) === 4) {
      return 'bu2';
    }
    const isNumber = chars && (chars[index - 1] === '第' || NUMBERS.includes(chars[index + 1]) || NUMBERS.includes(chars[index - 1] || ' '));
    if (char === '一' && syllable === 'yi1' && !isNumber && toneOf(next) !== 5) {
      return toneOf(next) === 4 ? 'yi2' : 'yi4';
    }
    if (toneOf(syllable) === 3 && toneOf(next) === 3) {
      return withTone(syllable, 2);
    }
    return syllable;
  });
}

// Decides how to speak a word.
//
// word:    the word record (simplified, traditional, pinyin)
// reading: the reading to speak, as stored (e.g. the Taiwan reading where
//          that is the one shown); word.pinyin if left out
// index:   what recordings there are, Sets: { words, syllables, ownSyllables
//          (the native speaker's), readings, sentences }
//
// Returns one of
//   { kind: 'word', file }           a recording of the word: "w/5b66-4e60"
//   { kind: 'syllables', files }     its syllables: ["s/xue2", "s/xi2"], or
//                                    the native speaker's: ["y/xue2", "y/xi2"]
//   { kind: 'voice', text }          the device's voice, reading the characters
//   { kind: 'none' }                 a sentence with no recording: not spoken
//                                    (the owner, 2026-12-14: its syllables one
//                                    by one sound choppy, and Firefox on
//                                    Android has no voice)
export function planSpeech(word, reading, index) {
  if (word.kind === 'sentence') {
    const file = sentenceRecording(word.simplified, index);
    return file ? { kind: 'word', file } : { kind: 'none' };
  }
  const wanted = reading || word.pinyin;
  // Recorded for this app (data/audio-yutu/words): named by the word and the
  // reading spoken, so used for exactly that reading, a character with
  // several readings (干 gān, gàn) included.
  const key = readingKey(word.simplified, wanted);
  if (index.readings?.has(key)) {
    return { kind: 'word', file: `r/${readingFileName(word.simplified, wanted)}` };
  }
  const chars = Array.from(word.simplified);
  const syllables = splitSyllables(wanted.split(',')[0]);
  const spoken = spokenSyllables(chars.length === syllables.length ? chars : null, syllables);
  const allHers = spoken.length > 0 && spoken.every((syllable) => index.ownSyllables?.has(syllable));
  const hers = { kind: 'syllables', files: spoken.map((syllable) => `y/${syllable}`) };
  if (allHers && chars.length === 1) {
    return hers;
  }
  // A recording speaks the usual reading. A word with several listed
  // readings ("hai2, huan2") is ambiguous, and one whose reading here is
  // another than the listed one is not what was recorded.
  const usual = wanted === word.pinyin && !wanted.includes(',');
  if (usual) {
    const recorded = [word.simplified, word.traditional].find((form) => index.words.has(form));
    if (recorded) {
      return { kind: 'word', file: `w/${wordFileName(recorded)}` };
    }
  }
  if (allHers) {
    return hers;
  }
  if (spoken.length > 0 && spoken.every((syllable) => index.syllables.has(syllable))) {
    return { kind: 'syllables', files: spoken.map((syllable) => `s/${syllable}`) };
  }
  return { kind: 'voice', text: word.simplified };
}
