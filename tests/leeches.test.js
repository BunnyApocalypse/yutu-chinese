// Tests for src/leeches.js: which cards are leeches, and the two exports.
//
// Run with: npm test

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  isLeech,
  isLeechAnswered,
  tamedSince,
  sameWrongTones,
  pastMissedChars,
  helpForLeech,
  lastMisses,
  lastMissOf,
  lapsesOf,
  findLeeches,
  describeLeech,
  leechList,
  leechPrompt,
  charResults,
  howCharDoes,
  leechCause,
  causesOfLeeches,
  causeOfAnswer,
  leechesMissedToday,
  withinLeechBudget,
  countsTowardLeechBudget,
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

test('counts the leeches tamed since a time, and tamed still', () => {
  const start = new Date('2026-11-01T09:00:00').getTime();
  const tamedLately = card(love, 'meaning', 9);
  const tamedLongAgo = card(love, 'tone', 8);
  const wildAgain = card(study, 'writing', 7);
  const fewLapses = card(study, 'meaning', 2);
  const review = (cardId, days, grade) => ({ cardId, time: start + days * DAY, grade });
  const reviews = [
    // Missed, right 3 days later (not yet), then 10 days later: tamed on day 10.
    review(tamedLately.id, 0, AGAIN),
    review(tamedLately.id, 3, GOOD),
    review(tamedLately.id, 10, GOOD),
    // Tamed on day -40, long before.
    review(tamedLongAgo.id, -50, AGAIN),
    review(tamedLongAgo.id, -40, GOOD),
    // Tamed on day 8, then forgotten again on day 20: not tamed now.
    review(wildAgain.id, 0, AGAIN),
    review(wildAgain.id, 8, GOOD),
    review(wildAgain.id, 20, AGAIN),
    // Not a leech at all.
    review(fewLapses.id, 0, AGAIN),
    review(fewLapses.id, 9, GOOD),
  ];
  const cards = [tamedLately, tamedLongAgo, wildAgain, fewLapses];
  assert.equal(tamedSince(cards, reviews, 6, start), 1);
  assert.equal(tamedSince(cards, reviews, 6, start - 60 * DAY), 2);
  assert.equal(tamedSince(cards, [], 6, start), 0);
});

test('a tone leech knows when a wrong tone repeats its last miss', () => {
  // 國家 answered guó jià when it was last forgotten: 家's 4th tone wrong.
  const repeats = sameWrongTones({ givenTones: [2, 4], passedPerChar: [true, false] });
  assert.equal(repeats(1, 4), true);
  assert.equal(repeats(1, 3), false);
  // 國 was right then: answering 2 again is no repeated mistake.
  assert.equal(repeats(0, 2), false);
  // No miss known, or one saved without tones: nothing repeats.
  assert.equal(sameWrongTones(null)(1, 4), false);
  assert.equal(sameWrongTones({ passedPerChar: [false] })(0, 4), false);
});

test('the leeches can be taken elsewhere as a list and as a prompt', () => {
  const leeches = findLeeches([love, study], [card(love, 'tone', 7), card(love, 'meaning', 6), card(study, 'writing', 8, '#simplified')], [], 6);
  // A writing card is listed in the script it is written in, the others in
  // the script the word is shown in.
  assert.equal(
    leechList(leeches, traditional, formatPinyin),
    'word\tpinyin\tmeaning\tcard\ttimes forgotten\tcharacter missed most\tcause\tyour way to remember it\n' +
      '学习\txuéxí\tto study; to learn\twriting\t8\t\t\t\n' +
      '愛\tài\tto love\ttones\t7\t\t\t\n' +
      '愛\tài\tto love\tmeaning\t6\t\t\t\n',
  );
  // Your own ways to remember them (ownTips.js): a word's, and a character's
  // (of a word of one character, its own).
  const own = new Map([['愛', 'A heart 心 inside.']]);
  const withOwn = leeches.map((leech) => (leech.word.id === study.id ? { ...leech, word: { ...leech.word, ownTip: 'Study, then practice' } } : leech));
  assert.match(leechList(withOwn, traditional, formatPinyin, own), /^学习\t.*\t学习: Study, then practice$/m);
  assert.match(leechList(withOwn, traditional, formatPinyin, own), /^愛\tài\tto love\ttones\t7\t\t\t愛: A heart 心 inside\.$/m);
  assert.match(leechPrompt(withOwn, traditional, formatPinyin, own), /\(forgotten 6 times\)\. What I use to remember it now: 愛: A heart 心 inside\.$/m);
  const prompt = leechPrompt(leeches, traditional, formatPinyin);
  // One line per word, with everything forgotten about it.
  assert.match(prompt, /^- 学习 \(xuéxí\): to study; to learn\. I keep forgetting: writing \(forgotten 8 times\)\.$/m);
  assert.match(prompt, /^- 愛 \(ài\): to love\. I keep forgetting: tones \(forgotten 7 times\); meaning \(forgotten 6 times\)\.$/m);
  assert.match(prompt, /mnemonic/);

  // Why a writing leech of several characters is forgotten, where known.
  const [writing] = leeches;
  writing.cause = 'word';
  assert.equal(describeLeech(writing), 'writing · forgotten 8 times · the word, not its characters');
  assert.match(leechList([writing], traditional, formatPinyin), /\twriting\t8\t\tthe word, not its characters\t\n$/);
  assert.match(
    leechPrompt([writing], traditional, formatPinyin),
    /I keep forgetting: writing \(forgotten 8 times\): I can write its characters in other words but forget that they make this word\./,
  );
  // Not known: nothing said.
  writing.cause = 'unclear';
  assert.equal(describeLeech(writing), 'writing · forgotten 8 times');
});

test("a writing leech's characters missed before: only those are traced", () => {
  const writing = card(study, 'writing', 8);
  const review = (passedPerChar, extra = {}) => ({ cardId: writing.id, grade: AGAIN, passedPerChar, ...extra });
  // 學 missed twice before, 習 never: only 學 counts.
  assert.deepEqual([...pastMissedChars(writing, [review([false, true]), review([false, true]), review([true, true])], 2)], [0]);
  // Both missed at one time or another.
  assert.deepEqual([...pastMissedChars(writing, [review([false, true]), review([true, false])], 2)].sort(), [0, 1]);
  // Right every time the app recorded: none (an empty set, not null).
  assert.equal(pastMissedChars(writing, [review([true, true])], 2).size, 0);
  // Nothing says which character: imported reviews, another card, "I know
  // this word", a review of the word written with other characters.
  assert.equal(pastMissedChars(writing, [{ cardId: writing.id, grade: AGAIN }], 2), null);
  assert.equal(pastMissedChars(writing, [{ ...review([false, true]), cardId: `${study.id}#tone` }], 2), null);
  assert.equal(pastMissedChars(writing, [review([false, true], { markedKnown: true })], 2), null);
  assert.equal(pastMissedChars(writing, [review([false, true, true])], 2), null);
  assert.equal(pastMissedChars(writing, [], 2), null);
});

test('a leech\'s help: which characters are traced, and when the word\'s link shows', () => {
  // One character's leech: only the one missed now and before, no link.
  assert.deepEqual(helpForLeech('character', [false, false], new Set([0])), { link: false, trace: [0] });
  // Missed now but right every time before: nothing to trace.
  assert.deepEqual(helpForLeech('character', [true, false], new Set([0])), { link: false, trace: [] });
  // The earlier reviews don't say which: every one missed now.
  assert.deepEqual(helpForLeech('character', [false, true, false], null), { link: false, trace: [0, 2] });
  // A verdict not given (null) is not a miss.
  assert.deepEqual(helpForLeech('character', [null, false], null), { link: false, trace: [1] });
  // Several characters, one of each, or not clear which: traced, with the link.
  for (const cause of ['characters', 'mixed', 'unclear']) {
    assert.deepEqual(helpForLeech(cause, [false, false], new Set([0, 1])), { link: true, trace: [0, 1] }, cause);
  }
  // The word itself: the link alone.
  assert.deepEqual(helpForLeech('word', [false, false], new Set([0, 1])), { link: true, trace: [] });
  // No cause worked out (a word of one character): traced, no link.
  assert.deepEqual(helpForLeech(null, [false], null), { link: false, trace: [0] });
});

// ---- What makes a writing leech: a character, or the word ----

// Words of the learner's: 學習 is the leech; 學校 and 練習 hold its characters.
const school = { id: '學校|xue2xiao4', traditional: '學校', simplified: '学校', pinyin: 'xue2xiao4' };
const practice = { id: '練習|lian4xi2', traditional: '練習', simplified: '练习', pinyin: 'lian4xi2' };
const learn = { id: '學|xue2', traditional: '學', simplified: '学', pinyin: 'xue2' };
const words = [study, school, practice, learn];
const wordOf = (id) => words.find((word) => word.id === id);
const writingCard = (word, { lapses = 0, reps = 5 } = {}) => ({
  id: `${word.id}#writing`,
  wordId: word.id,
  type: 'writing',
  fsrsState: { lapses, reps },
});
const answered = (word, passedPerChar, extra = {}) => ({ cardId: `${word.id}#writing`, wordId: word.id, passedPerChar, ...extra });
const times = (count, review) => Array.from({ length: count }, () => review);

test("a character's results in the app are counted by card and script", () => {
  const results = charResults(
    [
      answered(study, [false, true]),
      answered(study, [true, true]),
      answered(school, [true, false]),
      // Not counted: no verdicts (Skritter), another kind of card, "I know
      // this word", the word written with more characters then.
      { cardId: `${study.id}#writing`, wordId: study.id },
      { ...answered(study, [false, false]), cardId: `${study.id}#tone` },
      answered(study, [false, false], { markedKnown: true }),
      answered(study, [false, false, false]),
      // The simplified card counts under the simplified script.
      { ...answered(study, [false, true]), cardId: `${study.id}#writing#simplified` },
    ],
    wordOf,
  );
  assert.deepEqual(results.get('traditional|學').get(`${study.id}#writing`), { missed: 1, of: 2 });
  assert.deepEqual(results.get('traditional|學').get(`${school.id}#writing`), { missed: 0, of: 1 });
  assert.deepEqual(results.get('simplified|学').get(`${study.id}#writing#simplified`), { missed: 1, of: 1 });
  assert.equal(results.has('traditional|校'), true);
});

test('how a character does in other words', () => {
  const leechId = `${study.id}#writing`;
  const how = (reviews, others) => howCharDoes('學', 'traditional', leechId, charResults(reviews, wordOf), others);
  const schoolCard = writingCard(school);
  // Missed in a quarter of 4 reviews in another word or more: it slips there.
  assert.equal(how([...times(3, answered(school, [true, true])), answered(school, [false, true])], [{ card: schoolCard }]), 'weak');
  // Less often: written well. The leech's own reviews don't count.
  assert.equal(
    how([...times(3, answered(school, [true, true])), ...times(5, answered(study, [false, true]))], [{ card: schoolCard }]),
    'fine',
  );
  // Its own card a leech: it slips.
  assert.equal(how([], [{ card: writingCard(learn, { lapses: 9 }), leech: true, single: true }]), 'weak');
  // Missed in the app by another leech, even once.
  assert.equal(how([answered(school, [false, true])], [{ card: schoolCard, leech: true }]), 'weak');
  // No verdicts, but a word with it known well (Skritter's reviews): fine.
  assert.equal(how([], [{ card: writingCard(school, { reps: 4, lapses: 2 }) }]), 'fine');
  // Only words with it forgotten often or barely reviewed: not known.
  assert.equal(how([], [{ card: writingCard(school, { reps: 4, lapses: 3 }) }, { card: writingCard(practice, { reps: 2 }) }]), 'unknown');
  // In no other word.
  assert.equal(how([], []), 'alone');
});

test('the cause of a writing leech', () => {
  // Characters ever missed on the card, and how each does elsewhere.
  assert.equal(leechCause([true, false], ['weak', 'fine']), 'character');
  assert.equal(leechCause([true, true], ['weak', 'weak']), 'characters');
  assert.equal(leechCause([true, true], ['fine', 'fine']), 'word');
  assert.equal(leechCause([false, true], ['weak', 'fine']), 'word');
  assert.equal(leechCause([true, true], ['weak', 'fine']), 'mixed');
  assert.equal(leechCause([true, true], ['weak', 'alone']), 'unclear');
  assert.equal(leechCause([true, false], ['unknown', 'fine']), 'unclear');
  assert.equal(leechCause([false, false], ['fine', 'fine']), 'unclear');
  // Not known which character the card misses (only Skritter's reviews):
  // all are judged, and one known to slip is the likeliest.
  assert.equal(leechCause(null, ['fine', 'fine']), 'word');
  assert.equal(leechCause(null, ['weak', 'unknown']), 'character');
  assert.equal(leechCause(null, ['weak', 'fine']), 'character');
  assert.equal(leechCause(null, ['weak', 'weak']), 'characters');
  assert.equal(leechCause(null, ['fine', 'alone']), 'unclear');
});

test("the Words tab's writing leeches get their cause", () => {
  const leechCard = writingCard(study, { lapses: 8 });
  const cards = [leechCard, writingCard(school, { reps: 6, lapses: 0 }), writingCard(practice, { reps: 6, lapses: 1 })];
  const reviews = [answered(study, [false, false]), answered(study, [true, false])];
  const leeches = findLeeches(words, cards, reviews, 6);
  assert.equal(leeches.length, 1);
  // Both missed on the card, both written well in 學校 and 練習: the word.
  assert.equal(causesOfLeeches(leeches, words, cards, reviews).get(leechCard.id), 'word');
  // With 學 itself a leech, 學 slips too: one of each.
  const withLearn = [...cards, writingCard(learn, { lapses: 9 })];
  const more = findLeeches(words, withLearn, reviews, 6);
  assert.equal(causesOfLeeches(more, words, withLearn, reviews).get(leechCard.id), 'mixed');
  // A word of one character is its character.
  assert.equal(causesOfLeeches(more, words, withLearn, reviews).get(`${learn.id}#writing`), 'character');
});

test('the cause of a writing leech just answered, in Review', () => {
  const leechCard = writingCard(study, { lapses: 8 });
  const cards = [leechCard, writingCard(school, { reps: 6 }), writingCard(practice, { reps: 6 })];
  const results = charResults([], wordOf);
  const notLeech = () => false;
  // 學 missed now, 習 before: both written well elsewhere, so the word.
  assert.equal(causeOfAnswer(leechCard, study, [false, true], new Set([1]), results, cards, wordOf, notLeech), 'word');
  // With 學 a leech of its own: 學 slips, 習 doesn't.
  const withLearn = [...cards, writingCard(learn, { lapses: 9 })];
  const learnIsLeech = (card) => card.wordId === learn.id;
  assert.equal(causeOfAnswer(leechCard, study, [false, true], null, results, withLearn, wordOf, learnIsLeech), 'character');
  assert.equal(causeOfAnswer(leechCard, study, [false, false], null, results, withLearn, wordOf, learnIsLeech), 'mixed');
  // Verdicts not one per character (a sentence's gap): not known.
  assert.equal(causeOfAnswer(leechCard, study, [false], null, results, cards, wordOf, notLeech), null);
});

test('a character the learner said they know counts as written well (knownChars)', () => {
  const leechCard = writingCard(study, { lapses: 8 });
  const withLearn = [leechCard, writingCard(school, { reps: 6 }), writingCard(practice, { reps: 6 }), writingCard(learn, { lapses: 9 })];
  const results = charResults([], wordOf);
  const learnIsLeech = (card) => card.wordId === learn.id;
  // 學 is a leech of its own, so it slips: but the learner says they know it.
  assert.equal(causeOfAnswer(leechCard, study, [false, true], null, results, withLearn, wordOf, learnIsLeech), 'character');
  assert.equal(causeOfAnswer(leechCard, study, [false, true], null, results, withLearn, wordOf, learnIsLeech, new Set(['學'])), 'word');
  // In the Words tab too.
  const reviews = [answered(study, [false, false])];
  const leeches = findLeeches(words, withLearn, reviews, 6);
  assert.equal(causesOfLeeches(leeches, words, withLearn, reviews).get(leechCard.id), 'mixed');
  assert.equal(findLeeches(words, withLearn, reviews, 6, words, new Set(['學'])).find(({ card }) => card.id === leechCard.id).cause, 'word');
  // A word of one character is still its character.
  assert.equal(causesOfLeeches(leeches, words, withLearn, reviews, null, new Set(['學'])).get(`${learn.id}#writing`), 'character');
});

test('the leeches missed today are counted once each, in the order first missed', () => {
  const dayStart = Date.parse('2026-12-10T04:00:00');
  const hour = 60 * 60 * 1000;
  const leeches = new Set(['a#writing', 'b#writing', 'c#tone']);
  const reviews = [
    // Missed yesterday: not today's.
    { cardId: 'a#writing', time: dayStart - hour, grade: AGAIN },
    { cardId: 'b#writing', time: dayStart + 3 * hour, grade: AGAIN },
    { cardId: 'a#writing', time: dayStart + 2 * hour, grade: AGAIN },
    // Missed again later: still one.
    { cardId: 'b#writing', time: dayStart + 4 * hour, grade: AGAIN },
    // Right today: not missed.
    { cardId: 'c#tone', time: dayStart + hour, grade: GOOD },
    // Not a leech.
    { cardId: 'd#writing', time: dayStart + hour, grade: AGAIN },
    // "I know this word" is no miss.
    { cardId: 'c#tone', time: dayStart + 5 * hour, grade: AGAIN, markedKnown: true },
  ];
  assert.deepEqual(leechesMissedToday(reviews, dayStart, (id) => leeches.has(id)), ['a#writing', 'b#writing']);
});

test('a leech is within the budget while fewer than the limit were missed today, or if it is among the first', () => {
  const missed = ['a', 'b', 'c'];
  // Off: every leech is worked on.
  assert.equal(withinLeechBudget('z', missed, null), true);
  // Room left: any leech.
  assert.equal(withinLeechBudget('z', missed, 4), true);
  // Full: only those already among the first three.
  assert.equal(withinLeechBudget('b', missed, 3), true);
  assert.equal(withinLeechBudget('z', missed, 3), false);
  // A limit lowered during the day: the first two are worked on, not the third.
  assert.equal(withinLeechBudget('b', missed, 2), true);
  assert.equal(withinLeechBudget('c', missed, 2), false);
});

test('only writing leeches count toward the daily budget (the owner, 2026-12-15)', () => {
  assert.equal(countsTowardLeechBudget(card(study, 'writing', 8)), true);
  assert.equal(countsTowardLeechBudget(card(study, 'writing', 8, '#simplified')), true);
  for (const type of ['tone', 'meaning', 'pinyin']) {
    assert.equal(countsTowardLeechBudget(card(study, type, 8)), false);
  }
  // A card not (yet) held.
  assert.equal(countsTowardLeechBudget(undefined), false);
});
