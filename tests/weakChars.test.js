// Tests for src/weakChars.js: the characters missed across words, and how
// one is practiced.
//
// Run with: npm test

import test from 'node:test';
import assert from 'node:assert/strict';

import { weakCharacters, cueFor, readingIn, practiceWordFor } from '../src/weakChars.js';

const word = (traditional, simplified, pinyin) => ({ id: `${traditional}|${pinyin}`, traditional, simplified, pinyin, definition: '', order: 1 });
const study = word('學習', '学习', 'xue2xi2');
const school = word('學校', '学校', 'xue2xiao4');
const student = word('學生', '学生', 'xue2sheng5');
const what = word('什麼', '什么', 'shen2me5');
const words = [study, school, student, what];
// A writing review of a word: each character's verdict, true for passed.
const answered = (w, passedPerChar, simplified = false) => ({
  cardId: `${w.id}#writing${simplified ? '#simplified' : ''}`,
  wordId: w.id,
  passedPerChar,
});
const times = (count, review) => Array.from({ length: count }, () => review);

test('a character missed often in two words or more is weak', () => {
  const reviews = [
    // 學: missed 3 of 4 times, in 學習 and 學校.
    answered(study, [false, true]),
    answered(study, [false, true]),
    answered(school, [false, true]),
    answered(school, [true, true]),
    // 麼: missed often, but in one word only.
    ...times(4, answered(what, [true, false])),
  ];
  const weak = weakCharacters(reviews, words);
  assert.deepEqual(
    weak.map(({ char, script, missed, of }) => ({ char, script, missed, of })),
    [{ char: '學', script: 'traditional', missed: 3, of: 4 }],
  );
  // The words it was missed in, the most missed first.
  assert.deepEqual(weak[0].words.map(({ wordId }) => wordId), [study.id, school.id]);
});

test('too few reviews, or missed less than 40% of the time, is not weak', () => {
  // Missed in two words but only 2 reviews.
  assert.deepEqual(weakCharacters([answered(study, [false, true]), answered(school, [false, true])], words), []);
  // Missed 2 of 6 times: a third.
  const reviews = [answered(study, [false, true]), answered(school, [false, true]), ...times(4, answered(student, [true, true]))];
  assert.deepEqual(weakCharacters(reviews, words), []);
});

test('each script is counted apart, and known characters are left out', () => {
  const reviews = [
    ...times(2, answered(study, [false, true], true)),
    ...times(2, answered(school, [false, true], true)),
  ];
  const weak = weakCharacters(reviews, words);
  assert.deepEqual(weak.map(({ char, script }) => [char, script]), [['学', 'simplified']]);
  assert.deepEqual(weakCharacters(reviews, words, new Set(['学'])), []);
});

test('the most often missed come first', () => {
  const reviews = [
    // 學: 4 of 4.
    ...times(2, answered(study, [false, true])),
    ...times(2, answered(school, [false, true])),
    // 習 and 校 are in one word each; 生 below in one too. 什 and 麼: no.
    // 學 again in 學生, right: 4 of 6 in all.
    ...times(2, answered(student, [true, true])),
  ];
  const what2 = word('怎麼', '怎么', 'zen3me5');
  const moreWords = [...words, what2];
  const more = [
    ...reviews,
    // 麼: 4 of 4, in two words.
    ...times(2, answered(what, [true, false])),
    ...times(2, answered(what2, [true, false])),
  ];
  assert.deepEqual(weakCharacters(more, moreWords).map(({ char }) => char), ['麼', '學']);
});

test('the cue leaves the character out of its words', () => {
  const weak = { char: '學', script: 'traditional', words: [{ wordId: study.id }, { wordId: school.id }] };
  assert.equal(cueFor(weak, words), '～習 · ～校');
  assert.equal(cueFor(weak, words, 1), '～習');
});

test('the reading is the one the character has in its words', () => {
  const weak = { char: '麼', script: 'traditional', words: [{ wordId: what.id }] };
  assert.equal(readingIn(weak, words), 'me5');
  // A word whose syllables don't match its characters says nothing.
  const odd = word('什麼', '什么', 'shenme');
  assert.equal(readingIn(weak, [odd]), null);
});

test('a weak character is practiced as the learner’s own word for it, or one from the dictionary', () => {
  const weak = { char: '學', script: 'traditional', words: [{ wordId: study.id }] };
  const entries = [
    { traditional: '學', simplified: '学', pinyin: 'Xue2', meanings: ['surname Xue'] },
    { traditional: '學', simplified: '学', pinyin: 'xue2', meanings: ['to learn', 'to study', '(bound form) science'] },
  ];
  // From the dictionary, the entry with the reading it has in 學習.
  const made = practiceWordFor(weak, words, entries, { script: 'traditional' });
  assert.equal(made.id, '學|xue2');
  assert.equal(made.definition, 'to learn; to study; science');
  // The learner's own word of that one character, if there is one.
  const own = word('學', '学', 'xue2');
  assert.equal(practiceWordFor(weak, [...words, own], entries, { script: 'traditional' }), own);
  // Learning both scripts, in the script that is weak.
  const simplified = { ...weak, char: '学', script: 'simplified' };
  assert.equal(practiceWordFor(simplified, words, entries, { bothScripts: true }).cardScript, 'simplified');
  // No entry: nothing to practice.
  assert.equal(practiceWordFor({ ...weak, char: '㐀' }, words, [], {}), null);
});
