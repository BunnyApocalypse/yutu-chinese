// Puts the recordings where the app can fetch them one at a time, as
// copy-char-data.js does for the stroke data.
//
//   data/audio-cmn/words/      →  public/audio/w/   one recording per word
//   data/audio-cmn/syllables/  →  public/audio/s/   one per syllable and tone
//   data/audio-yutu/words/     →  public/audio/r/   our own, one per word and reading
//   data/audio-yutu/           →  public/audio/y/   the native speaker's syllables
//
// Two sets of syllables, so that a word put together from them is in one
// voice (planSpeech in src/speechPlan.js chooses): s/ is audio-cmn's, with
// the native speaker's only where audio-cmn's is faulty; y/ is all of hers,
// recorded as syllables (data/audio-yutu/syllables/) or as one-character
// words, which say a syllable just as well (docs/word-page.md).
//
// and writes public/audio/index.json, which lists what there is, so that the
// app never has to ask for a recording that does not exist.
//
// Runs automatically before `npm run dev` and `npm run build` (see the
// "predev" and "prebuild" lines in package.json).
//
// A word's file is named by its characters' Unicode numbers in hexadecimal,
// joined by hyphens, so 学习 becomes 5b66-4e60.mp3 (see copy-char-data.js for
// why). A syllable's file keeps its name: ma1.mp3, lv4.mp3 (v for ü).

import fs from 'node:fs';
import path from 'node:path';

import { readingKey, readingFileName, sentenceKey, sentenceFileName } from '../src/speechPlan.js';

const SOURCE = 'data/audio-cmn';
const OWN = 'data/audio-yutu';
const TARGET = 'public/audio';
// Raise this when the script changes what it writes, or existing copies
// will not be made again.
const AUDIO_VERSION = 10;

// Syllable recordings that are faulty in the source, each replaced by the
// recording of a one-character word saying exactly that syllable (the other
// speaker's voice). These were cut and joined in the middle of the vowel:
// the voice runs steady, then for about 10 ms one vibration no longer
// matches the next, and it carries on at another pitch, a step instead of
// a glide, which sounds glitchy or cut off. ma2 was found by the owner in
// "Basics of Chinese" (2026-12-05), niao3 in 鳥 (2026-12-08); a pitch
// check of all 1,707 syllables flagged 66 (docs/word-page.md), and these
// are the ones with a one-character word saying exactly that syllable. The
// owner listened to the words and found them good; pitch-bent repairs of
// the syllables sounded bad (2026-12-08). The other 43 were recorded again
// by the native speaker (data/audio-yutu/syllables/, 2026-12-14).
// 鸟 is left out as a word because the dictionary also gives diǎo, but its
// recording says niǎo. yan2 (heard in 延, cut off dead at its loudest) and
// shua1 (in 刷) were found by the owner on 2026-12-25; 刷 also has a rare
// reading shuà, but its recording says shuā.
const REPLACED_SYLLABLES = {
  bing3: '丙',
  chang2: '偿',
  chen4: '趁',
  chuan2: '船',
  di3: '抵',
  die2: '叠',
  han2: '含',
  huai2: '怀',
  liang3: '两',
  ling2: '灵',
  ling3: '领',
  lve4: '略',
  ma2: '麻',
  ming2: '名',
  neng2: '能',
  niao3: '鸟',
  niu3: '扭',
  pi2: '皮',
  shua1: '刷',
  tian2: '填',
  wo3: '我',
  xing2: '刑',
  xue2: '学',
  xue3: '雪',
  yan2: '盐',
};

// Faulty in the same way with no such word (or, shuo1, heard as glitchy by
// the owner, 2026-12-14): the native speaker's take their place in s/ too.
const FAULTY_SYLLABLES = new Set(
  ('tuo4 nie2 bang2 chen3 gang2 nve2 tie2 bo2 nu2 men4 pou2 ang5 heng2 tei2 a5 lun1 sen3 lie3 run3 le2 duan2 ' +
    'wu2 xiu3 lu3 zhe2 kuan2 min3 weng2 ao2 bin2 lun2 shang2 zhua2 zhuo3 hei3 ding2 miu3 nong4 ne1 zhou3 nve3 ' +
    'me3 mang4 shuo1').split(' '),
);

// The name of a word's file, without ".mp3". The same function is in
// src/speech.js; the two must agree.
export const wordFileName = (word) =>
  Array.from(word, (char) => char.codePointAt(0).toString(16)).join('-');

// "cmn-学习.mp3" → "学习"
const itemOf = (fileName) => path.basename(fileName, '.mp3').replace(/^cmn-/, '');

// Single characters with more than one reading in the dictionary (倒 dǎo and
// dào, 为 wéi and wèi): a recording, named only by its characters, says one
// of them, perhaps not the card's (the owner, 2026-10-31: 倒 dào was heard as
// dǎo). They are left out, and their syllable's recording is used instead,
// which says exactly the reading asked for. Readings differing only in a
// capital (a surname) count as one.
const readingsOf = new Map();
for (const line of fs.readFileSync('data/cedict/dictionary.tsv', 'utf8').split('\n')) {
  const [traditional, simplified, pinyin] = line.split('\t');
  if (line.startsWith('#') || !pinyin) {
    continue;
  }
  for (const form of new Set([traditional, simplified || traditional])) {
    if (Array.from(form).length === 1) {
      readingsOf.set(form, (readingsOf.get(form) || new Set()).add(pinyin.toLowerCase()));
    }
  }
}
export const hasOneReading = (item) => (readingsOf.get(item)?.size || 0) <= 1;

// The set also has patterns with gaps (从_到_) and a few interjections with
// names of their own (_hm1); only whole words and plain syllables are used.
const words = fs
  .readdirSync(`${SOURCE}/words`)
  .filter((name) => /^\p{Script=Han}+$/u.test(itemOf(name)) && hasOneReading(itemOf(name)));
const syllables = fs
  .readdirSync(`${SOURCE}/syllables`)
  .filter((name) => /^[a-z]+[1-5]$/.test(itemOf(name)));
// Words recorded for this app, named by their ID: 说话_shuo1hua4.mp3 (the
// simplified form and the reading). Played for exactly that reading.
const ownWords = fs.existsSync(`${OWN}/words`)
  ? fs.readdirSync(`${OWN}/words`).filter((name) => name.endsWith('.mp3')).sort()
  : [];
const ownWord = (name) => {
  const [simplified, pinyin] = path.basename(name, '.mp3').split('_');
  return { simplified, pinyin };
};

// The native speaker's syllables: each syllable and the file that says it.
// One recorded as a syllable comes first, then the first one-character word
// read that way (是 for shi4).
export const ownSyllables = new Map(
  (fs.existsSync(`${OWN}/syllables`) ? fs.readdirSync(`${OWN}/syllables`) : [])
    .filter((name) => /^[a-z]+[1-5]\.mp3$/.test(name))
    .sort()
    .map((name) => [itemOf(name), `${OWN}/syllables/${name}`]),
);
for (const name of ownWords) {
  const { simplified, pinyin } = ownWord(name);
  const syllable = pinyin.toLowerCase();
  if (Array.from(simplified).length === 1 && /^[a-z]+[1-5]$/.test(syllable) && !ownSyllables.has(syllable)) {
    ownSyllables.set(syllable, `${OWN}/words/${name}`);
  }
}

// Sentences recorded for this app, named by the sentence, punctuation left
// out (encode-recordings.js): 孩子们都在说话.mp3; copied to p/ under the
// Unicode numbers of their characters, as words are.
const ownSentences = fs.existsSync(`${OWN}/sentences`)
  ? fs.readdirSync(`${OWN}/sentences`).filter((name) => name.endsWith('.mp3')).sort()
  : [];

// Words and sentences of our own that were read again after the first reading
// was already in the app (its files in data/audio-yutu, without .mp3).
const READ_AGAIN = { words: ['读_du2'], sentences: ['请读一下这个字'] };

const indexFile = `${TARGET}/index.json`;
// `replaced`: the files under audio/ (without .mp3) that say something else
// than they once did: the syllables in s/ whose file is not audio-cmn's own
// (ours, or a word saying it) or was ours in version 9 (all those recorded
// as syllables), and what was read again. A device keeps every recording it has played, so when
// `version` changes the app fetches these again if it has them (speech.js).
const index = {
  version: AUDIO_VERSION,
  words: words.map(itemOf).sort(),
  syllables: syllables.map(itemOf).sort(),
  ownSyllables: [...ownSyllables.keys()].sort(),
  readings: ownWords.map((name) => readingKey(ownWord(name).simplified, ownWord(name).pinyin)),
  sentences: ownSentences.map((name) => sentenceKey(path.basename(name, '.mp3'))),
  replaced: [
    ...syllables
      .map(itemOf)
      .filter((item) => REPLACED_SYLLABLES[item] || fs.existsSync(`${OWN}/syllables/${item}.mp3`))
      .sort()
      .map((item) => `s/${item}`),
    ...READ_AGAIN.words.map((name) => `r/${readingFileName(ownWord(name).simplified, ownWord(name).pinyin)}`),
    ...READ_AGAIN.sentences.map(sentenceFileName),
  ],
};

function isUpToDate() {
  try {
    const existing = JSON.parse(fs.readFileSync(indexFile, 'utf8'));
    return (
      existing.version === AUDIO_VERSION &&
      existing.words.length === index.words.length &&
      fs.readdirSync(`${TARGET}/w`).length === words.length &&
      fs.readdirSync(`${TARGET}/s`).length === syllables.length &&
      fs.readdirSync(`${TARGET}/y`).length === ownSyllables.size &&
      fs.readdirSync(`${TARGET}/r`).length === ownWords.length &&
      fs.readdirSync(`${TARGET}/p`).length === ownSentences.length
    );
  } catch {
    return false;
  }
}

if (isUpToDate()) {
  console.log(`Recordings already in ${TARGET}, nothing to copy.`);
} else {
  fs.rmSync(TARGET, { recursive: true, force: true });
  fs.mkdirSync(`${TARGET}/w`, { recursive: true });
  fs.mkdirSync(`${TARGET}/s`, { recursive: true });
  fs.mkdirSync(`${TARGET}/y`, { recursive: true });
  fs.mkdirSync(`${TARGET}/r`, { recursive: true });
  fs.mkdirSync(`${TARGET}/p`, { recursive: true });
  for (const name of ownSentences) {
    fs.copyFileSync(`${OWN}/sentences/${name}`, `${TARGET}/${sentenceFileName(path.basename(name, '.mp3'))}.mp3`);
  }
  for (const name of ownWords) {
    const { simplified, pinyin } = ownWord(name);
    fs.copyFileSync(`${OWN}/words/${name}`, `${TARGET}/r/${readingFileName(simplified, pinyin)}.mp3`);
  }
  for (const name of words) {
    fs.copyFileSync(`${SOURCE}/words/${name}`, `${TARGET}/w/${wordFileName(itemOf(name))}.mp3`);
  }
  for (const [syllable, file] of ownSyllables) {
    fs.copyFileSync(file, `${TARGET}/y/${syllable}.mp3`);
  }
  for (const name of syllables) {
    const ownFile = `${OWN}/syllables/${itemOf(name)}.mp3`;
    const replacement = REPLACED_SYLLABLES[itemOf(name)];
    let from = `${SOURCE}/syllables/${name}`;
    if (FAULTY_SYLLABLES.has(itemOf(name))) {
      from = ownFile;
    } else if (replacement) {
      from = `${SOURCE}/words/cmn-${replacement}.mp3`;
    }
    fs.copyFileSync(from, `${TARGET}/s/${itemOf(name)}.mp3`);
  }
  // The recordings are CC BY-SA, which asks that the credit travels with them.
  fs.copyFileSync(`${SOURCE}/README.md`, `${TARGET}/README.md`);
  fs.copyFileSync(`${OWN}/README.md`, `${TARGET}/README-yutu.md`);
  fs.writeFileSync(indexFile, JSON.stringify(index));
  console.log(`Copied recordings of ${words.length} words and ${syllables.length} syllables to ${TARGET} (${ownSyllables.size} syllables, ${ownWords.length} words and ${ownSentences.length} sentences of our own).`);
}
