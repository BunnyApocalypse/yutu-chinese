// Tests for src/leeches.js: which cards are leeches, and the two exports.
//
// Run with: npm test

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  isLeech,
  isLeechAnswered,
  lastMisses,
  lastMissOf,
  lapsesOf,
  findLeeches,
  describeLeech,
  leechList,
  leechPrompt,
} from '../src/leeches.js';
import { gradeOptions, AGAIN, GOOD } from '../src/scheduler.js';
import { formatPinyin } from '../src/wordList.js';

const study = { id: '學習|xue2xi2', traditional: '學習', simplified: '学习', pinyin: 'xue2xi2', definition: 'to study;\tto learn', order: 2 };
const love = { id: '愛|ai4', traditional: '愛', simplified: '爱', pinyin: 'ai4', definition: 'to love', order: 1 };
const card = (word, type, lapses, suffix = '') => ({ id: `${word.id}#${type}${suffix}`, wordId: word.id, type, fsrsState: { lapses } });
const traditional = () => 'traditional';

test('a lapse is counted when a card that had been learned is forgotten', () => {
  // Learn a card, then forget it twice, a month apart each time.
  let state = null;
  let time = new Date('2026-01-05T09:00:00').getTime();
  for (const grade of [GOOD, GOOD, GOOD, AGAIN, GOOD, GOOD, AGAIN, GOOD]) {
    state = gradeOptions(state, new Date(time))[grade].fsrsState;
    time += 30 * 24 * 60 * 60 * 1000;
  }
  assert.equal(lapsesOf({ fsrsState: state }), 2);
  assert.equal(isLeech({ fsrsState: state }, 2), true);
  assert.equal(isLeech({ fsrsState: state }, 3), false);
  // A card never studied is no leech.
  assert.equal(lapsesOf(null), 0);
  assert.equal(isLeech(null, 2), false);
});

test('the leeches are found, most forgotten first, with the character missed most', () => {
  const cards = [
    card(love, 'meaning', 6),
    card(love, 'pinyin', 5),
    card(study, 'writing', 9, '#simplified'),
    card({ id: 'gone|x' }, 'meaning', 20),
  ];
  const review = (passedPerChar, script = 'simplified') => ({ wordId: study.id, type: 'writing', script, passedPerChar });
  const reviews = [
    review([true, false]),
    review([false, false]),
    review([true, true]),
    // The traditional card's reviews, and one from when the word was longer, do not count.
    review([false, true], 'traditional'),
    review([false, true, true]),
  ];
  const leeches = findLeeches([love, study], cards, reviews, 6);
  assert.deepEqual(leeches.map((leech) => [leech.card.id, leech.lapses]), [
    ['學習|xue2xi2#writing#simplified', 9],
    ['愛|ai4#meaning', 6],
  ]);
  assert.deepEqual(leeches[0].missedChar, { char: '习', missed: 2, of: 3 });
  assert.equal(leeches[0].script, 'simplified');
  assert.equal(leeches[1].missedChar, null);
  assert.equal(describeLeech(leeches[0]), 'writing · forgotten 9 times · 习 missed 2 of 3 times');
  assert.equal(describeLeech(leeches[1]), 'meaning · forgotten 6 times');
  // Without the reviews, the leeches are found all the same.
  assert.equal(findLeeches([love, study], cards, [], 6)[0].missedChar, null);
});

const DAY = 24 * 60 * 60 * 1000;

test('a leech is tamed by a right answer a week or more after its last miss', () => {
  const start = new Date('2026-11-01T09:00:00').getTime();
  const leech = { ...card(love, 'meaning', 7), firstReviewedAt: start - 100 * DAY };
  const miss = (time, cardId = leech.id) => ({ cardId, time, grade: AGAIN });
  const right = (time) => ({ cardId: leech.id, time, grade: GOOD });
  // Missed, then right 3 and 6 days later: still a leech.
  let reviews = [miss(start - 50 * DAY), miss(start), right(start + 3 * DAY), right(start + 6 * DAY)];
  let misses = lastMisses(reviews);
  assert.equal(lastMissOf(leech, misses), start);
  assert.equal(isLeech({ ...leech, lastReviewedAt: start + 6 * DAY }, 6, lastMissOf(leech, misses)), true);
  // Right 7 days after the miss: tamed.
  assert.equal(isLeech({ ...leech, lastReviewedAt: start + 7 * DAY }, 6, start), false);
  // Without knowing the last miss, it counts as a leech, as before.
  assert.equal(isLeech({ ...leech, lastReviewedAt: start + 7 * DAY }, 6, null), true);
  // Forgotten again: a leech again.
  reviews = [...reviews, right(start + 7 * DAY), miss(start + 40 * DAY)];
  misses = lastMisses(reviews);
  assert.equal(isLeech({ ...leech, lastReviewedAt: start + 40 * DAY }, 6, lastMissOf(leech, misses)), true);
  // Another card's misses, and "I know this word", don't count.
  misses = lastMisses([miss(start), miss(start + 30 * DAY, 'other#meaning'), { ...miss(start + 30 * DAY), markedKnown: true }]);
  assert.equal(lastMissOf(leech, misses), start);
  // A card started over begins afresh: misses before it don't count.
  assert.equal(lastMissOf({ ...leech, firstReviewedAt: start + DAY }, misses), null);
  // Too few lapses: no leech, tamed or not.
  assert.equal(isLeech({ ...leech, lastReviewedAt: start }, 8, start), false);
});

test('a leech just answered: wrong is a leech, right a week after the last miss tames it', () => {
  const start = new Date('2026-11-01T09:00:00').getTime();
  const leech = { ...card(love, 'tone', 7), lastReviewedAt: start + 2 * DAY };
  // Answered right 8 days after the miss: tamed by this answer.
  assert.equal(isLeechAnswered(leech, 6, start, true, start + 8 * DAY), false);
  // Right, but only 5 days after: still a leech.
  assert.equal(isLeechAnswered(leech, 6, start, true, start + 5 * DAY), true);
  // A tamed leech answered wrong is one again.
  const tamed = { ...leech, lastReviewedAt: start + 10 * DAY };
  assert.equal(isLeechAnswered(tamed, 6, start, false, start + 30 * DAY), true);
  // Not judged by the app (the learner grades it): as things stood before the answer.
  assert.equal(isLeechAnswered(tamed, 6, start, null, start + 30 * DAY), false);
  assert.equal(isLeechAnswered(leech, 6, start, null, start + 30 * DAY), true);
  // Last miss unknown: a leech.
  assert.equal(isLeechAnswered(tamed, 6, null, true, start + 30 * DAY), true);
});

test('tamed leeches are left out of the list', () => {
  const start = new Date('2026-11-01T09:00:00').getTime();
  const tamed = { ...card(love, 'meaning', 9), firstReviewedAt: start - 90 * DAY, lastReviewedAt: start + 20 * DAY };
  const wild = { ...card(love, 'tone', 7), firstReviewedAt: start - 90 * DAY, lastReviewedAt: start + 2 * DAY };
  const reviews = [
    { cardId: tamed.id, time: start, grade: AGAIN },
    { cardId: tamed.id, time: start + 20 * DAY, grade: GOOD },
    { cardId: wild.id, time: start, grade: AGAIN },
    { cardId: wild.id, time: start + 2 * DAY, grade: GOOD },
  ];
  assert.deepEqual(findLeeches([love], [tamed, wild], reviews, 6).map((leech) => leech.card.id), [wild.id]);
  // Without the reviews, both are listed.
  assert.equal(findLeeches([love], [tamed, wild], [], 6).length, 2);
});

test('the leeches can be taken elsewhere as a list and as a prompt', () => {
  const leeches = findLeeches([love, study], [card(love, 'tone', 7), card(love, 'meaning', 6), card(study, 'writing', 8, '#simplified')], [], 6);
  // A writing card is listed in the script it is written in, the others in
  // the script the word is shown in.
  assert.equal(
    leechList(leeches, traditional, formatPinyin),
    'word\tpinyin\tmeaning\tcard\ttimes forgotten\tcharacter missed most\n' +
      '学习\txuéxí\tto study; to learn\twriting\t8\t\n' +
      '愛\tài\tto love\ttones\t7\t\n' +
      '愛\tài\tto love\tmeaning\t6\t\n',
  );
  const prompt = leechPrompt(leeches, traditional, formatPinyin);
  // One line per word, with everything forgotten about it.
  assert.match(prompt, /^- 学习 \(xuéxí\): to study; to learn\. I keep forgetting: writing \(forgotten 8 times\)\.$/m);
  assert.match(prompt, /^- 愛 \(ài\): to love\. I keep forgetting: tones \(forgotten 7 times\); meaning \(forgotten 6 times\)\.$/m);
  assert.match(prompt, /mnemonic/);
});
