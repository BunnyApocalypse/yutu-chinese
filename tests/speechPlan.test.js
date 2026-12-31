// Tests for src/speechPlan.js: how a word is to be spoken.
//
// Run with: npm test

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { planSpeech, spokenSyllables, wordFileName, sentenceKey, sentenceRecording } from '../src/speechPlan.js';
import { wordFileName as copiedFileName, hasOneReading, ownSyllables } from '../scripts/copy-audio.js';
import { BASICS_RECORDINGS } from '../src/basicsSounds.js';

const index = {
  words: new Set(['学习', '你好']),
  syllables: new Set(['ni2', 'ni3', 'hao3', 'xing1', 'qi1', 'qi2', 'bu2', 'bu4', 'shi4', 'yi1', 'yi2', 'yi4', 'tian1', 'ge4', 'di4', 'hen3', 'hen2']),
};
const word = (simplified, pinyin, traditional = simplified) => ({ simplified, traditional, pinyin });

test('a recorded word is played from its recording', () => {
  assert.deepEqual(planSpeech(word('学习', 'xue2xi2', '學習'), null, index), { kind: 'word', file: 'w/5b66-4e60' });
  assert.equal(wordFileName('学习'), '5b66-4e60');
  // The script that names the files and the app agree.
  assert.equal(copiedFileName('学习'), wordFileName('学习'));
});

test('a single character with several readings has no recording of its own', () => {
  // The recording says one reading, perhaps not the card's (倒 dǎo, dào).
  assert.equal(hasOneReading('倒'), false);
  assert.equal(hasOneReading('为'), false);
  assert.equal(hasOneReading('爲'), false);
  // One reading, or a surname's capital only.
  assert.equal(hasOneReading('我'), true);
  assert.equal(hasOneReading('学习'), true);
});

test('another reading than the usual one is spoken syllable by syllable', () => {
  const week = word('星期', 'xing1qi1');
  // No recording: its syllables.
  assert.deepEqual(planSpeech(week, null, index), { kind: 'syllables', files: ['s/xing1', 's/qi1'] });
  // The Taiwan reading, exactly as asked for, even if the word were recorded.
  const recorded = { ...index, words: new Set(['星期']) };
  assert.deepEqual(planSpeech(week, 'xing1qi2', recorded), { kind: 'syllables', files: ['s/xing1', 's/qi2'] });
  assert.deepEqual(planSpeech(week, 'xing1qi1', recorded), { kind: 'word', file: 'w/661f-671f' });
});

test('a word with a syllable that has no recording is left to the device\'s voice', () => {
  // Few neutral-tone syllables are recorded.
  assert.deepEqual(planSpeech(word('朋友', 'peng2you5'), null, index), { kind: 'voice', text: '朋友' });
  assert.deepEqual(planSpeech(word('好', 'hao3, hao4'), null, { ...index, words: new Set(['好']) }), { kind: 'syllables', files: ['s/hao3'] });
});

test('the native speaker\'s syllables are used where the whole word can be in her voice', () => {
  const withOwn = { ...index, words: new Set(['事', '是非']), ownSyllables: new Set(['shi4', 'ni2', 'hao3', 'bu2', 'fei1', 'men5']) };
  // A single character: before audio-cmn's recording of it.
  assert.deepEqual(planSpeech(word('事', 'shi4'), null, withOwn), { kind: 'syllables', files: ['y/shi4'] });
  // A longer word: audio-cmn's recording of the whole word comes first.
  assert.equal(planSpeech(word('是非', 'shi4fei1'), null, withOwn).file, 'w/662f-975e');
  // No recording: hers if she has every syllable as it is spoken.
  assert.deepEqual(planSpeech(word('你好', 'ni3hao3'), null, withOwn).files, ['y/ni2', 'y/hao3']);
  assert.deepEqual(planSpeech(word('不是', 'bu4shi4'), null, withOwn).files, ['y/bu2', 'y/shi4']);
  // One is missing: none of hers, or the voice would change within the word.
  assert.deepEqual(planSpeech(word('一事', 'yi1shi4'), null, withOwn).files, ['s/yi2', 's/shi4']);
  // Her recording of the word itself comes before everything.
  assert.equal(planSpeech(word('事', 'shi4'), null, { ...withOwn, readings: new Set(['事|shi4']) }).file, 'r/4e8b_shi4');
});

test('her one-character words count as syllables, after those recorded as syllables', () => {
  assert.match(ownSyllables.get('shi4'), /words\/._shi4\.mp3$/);
  assert.equal(ownSyllables.get('tuo4'), 'data/audio-yutu/syllables/tuo4.mp3');
  for (const [syllable, file] of ownSyllables) {
    assert.match(syllable, /^[a-z]+[1-5]$/);
    assert.ok(fs.existsSync(file), file);
  }
});

test('tones are spoken as they change before other tones', () => {
  assert.deepEqual(spokenSyllables(['你', '好'], ['ni3', 'hao3']), ['ni2', 'hao3']);
  assert.deepEqual(spokenSyllables(['不', '是'], ['bu4', 'shi4']), ['bu2', 'shi4']);
  assert.deepEqual(spokenSyllables(['不', '好'], ['bu4', 'hao3']), ['bu4', 'hao3']);
  assert.deepEqual(spokenSyllables(['一', '个'], ['yi1', 'ge4']), ['yi2', 'ge4']);
  assert.deepEqual(spokenSyllables(['一', '天'], ['yi1', 'tian1']), ['yi4', 'tian1']);
  // A number read out keeps its tone, and so does 一 at the end.
  assert.deepEqual(spokenSyllables(['第', '一', '天'], ['di4', 'yi1', 'tian1']), ['di4', 'yi1', 'tian1']);
  assert.deepEqual(spokenSyllables(['十', '一'], ['shi2', 'yi1']), ['shi2', 'yi1']);
  // Without characters to go by, only the third-tone rule applies.
  assert.deepEqual(spokenSyllables(null, ['yi1', 'ge4', 'hen3', 'hao3']), ['yi1', 'ge4', 'hen2', 'hao3']);
});

test('the recordings in the repository are those the README describes', () => {
  const words = fs.readdirSync('data/audio-cmn/words');
  const syllables = fs.readdirSync('data/audio-cmn/syllables');
  assert.ok(words.length > 8000 && words.includes('cmn-学习.mp3'));
  assert.ok(syllables.includes('cmn-ma1.mp3') && syllables.includes('cmn-lv4.mp3'));
});

test('every recording "Basics of Chinese" plays is in the repository', () => {
  const nameOf = (file) => file.replace(/^cmn-|\.mp3$/g, '');
  const words = new Set(fs.readdirSync('data/audio-cmn/words').map((file) => `w/${copiedFileName(nameOf(file))}`));
  const syllables = new Set(fs.readdirSync('data/audio-cmn/syllables').map((file) => `s/${nameOf(file)}`));
  for (const name of BASICS_RECORDINGS) {
    assert.ok(words.has(name) || syllables.has(name), name);
  }
});

test('a word recorded for this app is played for exactly its reading', () => {
  const withOwn = { ...index, readings: new Set(['干|gan4', '说话|shuo1hua4', '星期天|xing1qi1tian1']) };
  // 干 has two readings: the recording of gàn plays for gàn only.
  assert.deepEqual(planSpeech(word('干', 'gan4', '幹'), null, withOwn), { kind: 'word', file: 'r/5e72_gan4' });
  assert.notEqual(planSpeech(word('干', 'gan1', '乾'), null, withOwn).file, 'r/5e72_gan4');
  assert.deepEqual(planSpeech(word('说话', 'shuo1hua4', '說話'), null, withOwn), { kind: 'word', file: 'r/8bf4-8bdd_shuo1hua4' });
  // A capital in the pinyin makes no difference.
  assert.equal(planSpeech(word('星期天', 'Xing1qi1tian1'), null, withOwn).kind, 'word');
  // Another reading asked for (a Taiwan one) is not what was recorded.
  assert.notEqual(planSpeech(word('说话', 'shuo1hua4', '說話'), 'shuo1hua5', withOwn).file, 'r/8bf4-8bdd_shuo1hua4');
});

test('a sentence is played only from its own recording, found by its characters', () => {
  const index = { words: new Set(['说话']), syllables: new Set(['hai2', 'zi5', 'men5', 'dou1', 'zai4', 'shuo1', 'hua4']), sentences: new Set(['孩子们都在说话']) };
  const sentence = { kind: 'sentence', simplified: '孩子们都在说话。', traditional: '孩子們都在說話。', pinyin: 'Háizimen dōu zài shuōhuà.' };
  assert.equal(sentenceKey('孩子们 都在说话。'), '孩子们都在说话');
  assert.equal(sentenceKey('喂，你好！请问王老师在吗？'), '喂你好请问王老师在吗');
  assert.deepEqual(planSpeech(sentence, sentence.pinyin, index), { kind: 'word', file: `p/${wordFileName('孩子们都在说话')}` });
  assert.equal(sentenceRecording('孩子们都在说话', index), `p/${wordFileName('孩子们都在说话')}`);
  // Another sentence: neither its syllables nor the device's voice.
  const other = { ...sentence, simplified: '他在说话。' };
  assert.deepEqual(planSpeech(other, other.pinyin, index), { kind: 'none' });
  assert.equal(sentenceRecording('他在说话。', index), null);
  // An index without sentences (an older index.json).
  assert.deepEqual(planSpeech(sentence, sentence.pinyin, { words: new Set(), syllables: new Set() }), { kind: 'none' });
});
