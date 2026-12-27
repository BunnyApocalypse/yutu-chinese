// Tests for the parts of the app that are plain calculation (no browser
// needed). Run them with `npm test`. They use Node's built-in test runner, so
// there is nothing extra to install.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import {
  gradeOptions,
  replay,
  retrievability,
  gradeButtons,
  gradeFor,
  setTargetRetention,
  DEFAULT_TARGET_RETENTION,
  AGAIN,
  HARD,
  GOOD,
  EASY,
  RELEARNING,
} from '../src/scheduler.js';
import {
  planSession,
  nextToLearn,
  startOfStudyDay,
  suggestGrade,
  judgeChar,
  formatInterval,
  cardId,
  cardIdFor,
  allCardIds,
  otherScriptCardId,
  lessonSteps,
  CARD_TYPES,
  SIBLING_GAP_MS,
  startingTypeFirst,
  practiceCards,
} from '../src/session.js';
import { splitSyllables, toneAnswers, readingsFor, describeReading } from '../src/tones.js';
import { showReading } from '../src/readingStyle.js';

// The tone table the app uses (see data/cedict/README.md).
const toneTable = JSON.parse(fs.readFileSync('data/cedict/tones.json', 'utf8'));
import { parseWordList, wordId, formatPinyin } from '../src/wordList.js';
import { checkBackup } from '../src/backup.js';
import { cardsLearnedInSimplified } from '../src/scriptCards.js';

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;

// Local time, so the 4:00 day boundary behaves the same in any time zone.
const at = (text) => new Date(text).getTime();

function makeWords(count) {
  return Array.from({ length: count }, (unused, index) => ({ id: `w${index}`, order: index }));
}

test('a new card comes back within minutes, except when graded Easy', () => {
  const now = new Date(at('2026-10-12T10:00:00'));
  const options = gradeOptions(null, now);
  assert.ok(options[AGAIN].due - now.getTime() <= 2 * MINUTE);
  assert.ok(options[GOOD].due - now.getTime() <= 15 * MINUTE);
  assert.ok(options[EASY].due - now.getTime() >= DAY);
});

test('with two grade buttons, Wrong is Again and Right is always Good', () => {
  assert.deepEqual(gradeButtons('four').map((grade) => grade.label), ['Again', 'Hard', 'Good', 'Easy']);
  assert.deepEqual(gradeButtons('two').map((grade) => [grade.label, grade.value]), [['Wrong', AGAIN], ['Right', GOOD]]);
  // A suggested Hard (a written word with mistakes) or Easy is Right.
  assert.deepEqual([AGAIN, HARD, GOOD, EASY].map((value) => gradeFor(value, 'two')), [AGAIN, GOOD, GOOD, GOOD]);
  // With four, every grade stays as it is.
  assert.deepEqual([AGAIN, HARD, GOOD, EASY].map((value) => gradeFor(value, 'four')), [AGAIN, HARD, GOOD, EASY]);
});

test('a higher target for remembering brings cards back sooner', () => {
  // Five Goods from new, without fuzz's small random changes being able to
  // hide the difference: the gaps in days after the first learning step.
  function gaps(target) {
    setTargetRetention(target);
    let now = new Date('2026-01-01T08:00:00Z');
    let state = null;
    const days = [];
    for (let review = 0; review < 5; review += 1) {
      const outcome = gradeOptions(state, now)[GOOD];
      days.push((outcome.due - now.getTime()) / 86400000);
      state = outcome.fsrsState;
      now = new Date(outcome.due);
    }
    return days.slice(1);
  }
  const at95 = gaps(0.95);
  const at90 = gaps(0.9);
  setTargetRetention(DEFAULT_TARGET_RETENTION);
  assert.ok(at95.at(-1) < 30, `at 95%: ${at95}`);
  assert.ok(at90.at(-1) > 100, `at 90%: ${at90}`);
  at95.forEach((gap, index) => assert.ok(gap <= at90[index]));
});

test('better grades never bring a card back sooner', () => {
  const start = new Date(at('2026-10-12T10:00:00'));
  // Take a card through its learning steps into normal review.
  let state = gradeOptions(null, start)[GOOD];
  state = gradeOptions(state.fsrsState, new Date(state.due))[GOOD];
  const reviewTime = new Date(state.due);
  const options = gradeOptions(state.fsrsState, reviewTime);
  assert.ok(options[AGAIN].due <= options[HARD].due);
  assert.ok(options[HARD].due <= options[GOOD].due);
  assert.ok(options[GOOD].due <= options[EASY].due);
  // A remembered card is scheduled days ahead; a forgotten one comes back soon.
  assert.ok(options[GOOD].due - reviewTime.getTime() >= DAY);
  assert.ok(options[AGAIN].due - reviewTime.getTime() < DAY);
});

test('saved card state survives being written to a backup and read back', () => {
  const now = new Date(at('2026-10-12T10:00:00'));
  const first = gradeOptions(null, now)[GOOD];
  const reloaded = JSON.parse(JSON.stringify(first.fsrsState));
  const again = gradeOptions(reloaded, new Date(first.due))[GOOD];
  assert.ok(again.due > first.due);
});

test('cards are scheduled with FSRS-6 and its default weights', () => {
  // A new card's first stability is the weight of its grade: w[0] to w[3]
  // of FSRS-6's defaults. FSRS-7 would give other numbers: moving to it is
  // its own decision (src/scheduler.js).
  const now = new Date('2026-10-12T10:00:00Z');
  const options = gradeOptions(null, now);
  assert.deepEqual(
    [AGAIN, HARD, GOOD].map((grade) => options[grade].fsrsState.stability),
    [0.212, 1.2931, 2.3065],
  );
  // Hard on the first learning step: halfway between 1 and 10 minutes
  // (6 minutes before ts-fsrs 6, which rounded to the minute).
  assert.equal(options[HARD].due - now.getTime(), 5.5 * MINUTE);
});

test('a card saved before ts-fsrs 6 carries on as it would have', () => {
  // As the app saved it with ts-fsrs 5.4.2, `elapsed_days` included. The
  // numbers expected are 5.4.2's own for this card (2026-12-08).
  const saved = {
    due: '2026-10-10T10:00:00.000Z', stability: 12.5, difficulty: 5.2, elapsed_days: 4, scheduled_days: 8,
    learning_steps: 0, reps: 6, lapses: 1, state: 2, last_review: '2026-10-02T10:00:00.000Z',
  };
  const now = new Date('2026-10-12T10:00:00Z');
  const options = gradeOptions(saved, now);
  assert.deepEqual(
    [AGAIN, HARD, GOOD, EASY].map((grade) => [options[grade].fsrsState.stability, options[grade].fsrsState.difficulty]),
    [[1.51601397, 8.40750101], [25.59580764, 6.79876469], [34.27553649, 5.19002837], [53.28340229, 3.58129205]],
  );
  assert.equal(retrievability(saved, now), 0.91458592);
});

test('replaying a card\'s reviews gives the state that was saved with it', () => {
  // Review a card as the app does: each review starts from the saved state
  // and is made some time after the card fell due.
  let state = null;
  let due = null;
  let time = at('2026-01-05T09:00:00');
  const reviews = [];
  for (const grade of [GOOD, GOOD, GOOD, HARD, GOOD, AGAIN, GOOD, GOOD, EASY, GOOD, GOOD, GOOD]) {
    ({ fsrsState: state, due } = gradeOptions(state, new Date(time))[grade]);
    reviews.push({ time, grade });
    // Replaying works out only the grade given (see replay); it must match
    // gradeOptions after every review, not just the last.
    assert.deepEqual(replay(reviews), { fsrsState: state, due });
    time = due + 7 * 60 * 60 * 1000;
  }
  // Reviews made early, before the card fell due, too.
  for (const grade of [GOOD, AGAIN, HARD, EASY]) {
    time = reviews.at(-1).time + 3 * 60 * 60 * 1000;
    ({ fsrsState: state, due } = gradeOptions(state, new Date(time))[grade]);
    reviews.push({ time, grade });
    assert.deepEqual(replay(reviews), { fsrsState: state, due });
  }
  time = due + 7 * 60 * 60 * 1000;
  for (const grade of [GOOD, GOOD, GOOD]) {
    ({ fsrsState: state, due } = gradeOptions(state, new Date(time))[grade]);
    reviews.push({ time, grade });
    time = due + 7 * 60 * 60 * 1000;
  }
  // Long intervals are varied a little at random ("fuzz"); this only works
  // because that variation comes out the same for the same review.
  assert.ok(due - reviews.at(-1).time > 10 * DAY);
  assert.deepEqual(replay(reviews), { fsrsState: state, due });
  // The order the reviews are handed over in does not matter.
  assert.deepEqual(replay([...reviews].reverse()), { fsrsState: state, due });
  assert.equal(replay([]), null);
});

test('the study day starts at 4:00', () => {
  assert.equal(startOfStudyDay(at('2026-10-12T10:00:00')), at('2026-10-12T04:00:00'));
  assert.equal(startOfStudyDay(at('2026-10-12T03:59:00')), at('2026-10-11T04:00:00'));
  assert.equal(startOfStudyDay(at('2026-10-12T04:00:00')), at('2026-10-12T04:00:00'));
});

// ---- Session planning ----

const ALL_TYPES = { newWordsPerDay: 5, enabledTypes: CARD_TYPES };
const WRITING_ONLY = { newWordsPerDay: 5, enabledTypes: ['writing'] };

// A studied card for makeCards below.
function studied(wordId, type, { due, first, last }) {
  return [cardId(wordId, type), { due, firstReviewedAt: first, lastReviewedAt: last ?? first }];
}

test('words that have not been learned are never reviewed; the Learn tab takes them in order', () => {
  const words = makeWords(30).reverse();
  const now = at('2026-10-12T10:00:00');
  const plan = planSession(words, new Map(), now, ALL_TYPES);
  assert.equal(plan.next, null);
  assert.equal(plan.waitingCount, 30);
  assert.equal(plan.learnedToday, 0);
  assert.equal(nextToLearn(words, new Map()).id, 'w0');

  // Once learned, a word's cards come up as new ones, the first kind first.
  const learned = words.map((word) => (word.id === 'w0' ? { ...word, learnedAt: now - MINUTE } : word));
  const after = planSession(learned, new Map(), now, ALL_TYPES);
  assert.deepEqual([after.next.word.id, after.next.type, after.next.card], ['w0', 'meaning', null]);
  assert.equal(after.newCardCount, 4);
  assert.equal(after.waitingCount, 29);
  assert.equal(after.learnedToday, 1);
  assert.equal(nextToLearn(learned, new Map()).id, 'w1');
  // A word from before there was a Learn tab counts as learned by its cards.
  const cards = new Map([studied('w1', 'writing', { due: now + DAY, first: now - 3 * DAY })]);
  assert.equal(nextToLearn(learned, cards).id, 'w2');
  assert.equal(nextToLearn([], new Map()), null);
});

test('due cards come before new ones, longest overdue first', () => {
  const now = at('2026-10-12T10:00:00');
  const old = now - 3 * DAY;
  const cards = new Map([
    studied('w0', 'writing', { due: now - 5 * MINUTE, first: old }),
    studied('w1', 'writing', { due: now - 60 * MINUTE, first: old }),
    studied('w2', 'writing', { due: now + 30 * MINUTE, first: old }),
  ]);
  const plan = planSession(makeWords(5), cards, now, WRITING_ONLY);
  assert.equal(plan.next.word.id, 'w1');
  assert.equal(plan.next.type, 'writing');
  assert.equal(plan.dueCount, 2);
  assert.equal(plan.nextDueAt, now + 30 * MINUTE);
});

test('a card forgotten is relearning, in the numbering session.js reads', () => {
  const now = new Date(at('2026-10-12T10:00:00'));
  const learned = gradeOptions(null, now)[EASY].fsrsState;
  const later = new Date(now.getTime() + 10 * DAY);
  const forgotten = gradeOptions(learned, later)[AGAIN];
  assert.equal(forgotten.fsrsState.state, RELEARNING);
  // Its relearning step: back within the sitting.
  assert.ok(forgotten.due - later.getTime() <= 10 * MINUTE);
});

test('a card forgotten today comes back before cards due earlier; leeches beyond the budget come last', () => {
  const now = at('2026-10-12T10:00:00');
  const old = now - 30 * DAY;
  const relearning = (wordId, { due, last }) => [
    cardId(wordId, 'writing'),
    { id: cardId(wordId, 'writing'), due, firstReviewedAt: old, lastReviewedAt: last, fsrsState: { state: RELEARNING } },
  ];
  const cards = new Map([
    // Due for days: first by the old order.
    studied('w0', 'writing', { due: now - 3 * DAY, first: old }),
    // Forgotten 20 minutes ago, its 10 minutes up.
    relearning('w1', { due: now - 10 * MINUTE, last: now - 20 * MINUTE }),
    // Forgotten yesterday and not relearned: an ordinary due card now.
    relearning('w2', { due: now - DAY, last: now - DAY - 10 * MINUTE }),
    // A leech beyond the budget, longest overdue of all.
    studied('w3', 'writing', { due: now - 10 * DAY, first: old }),
  ]);
  const leech = cards.get(cardId('w3', 'writing'));
  // The cards in the order Review takes them, one at a time.
  const order = (options) => {
    const taken = [];
    let left = new Map(cards);
    while (left.size > 0) {
      const id = planSession(makeWords(4), left, now, options).next.word.id;
      taken.push(id);
      left = new Map([...left].filter(([key]) => key !== cardId(id, 'writing')));
    }
    return taken;
  };
  assert.deepEqual(order({ ...WRITING_ONLY, beyondLeechBudget: (card) => card === leech }), ['w1', 'w0', 'w2', 'w3']);
  // Without a budget, longest overdue first after the card forgotten today.
  assert.deepEqual(order(WRITING_ONLY), ['w1', 'w3', 'w0', 'w2']);
});

test('the cards reviewed today and those coming later today and tomorrow are counted by the study day', () => {
  const now = at('2026-10-12T22:00:00');
  const cards = new Map([
    // Reviewed today (the day began at 4:00), coming back later today.
    studied('w0', 'writing', { due: at('2026-10-13T02:00:00'), first: at('2026-10-10T09:00:00'), last: at('2026-10-12T21:00:00') }),
    // Reviewed today, coming back tomorrow (from 4:00 on the 13th).
    studied('w1', 'writing', { due: at('2026-10-13T04:00:00'), first: at('2026-10-12T05:00:00') }),
    // Reviewed yesterday, due on the day after tomorrow.
    studied('w2', 'writing', { due: at('2026-10-14T04:00:00'), first: at('2026-10-12T03:00:00') }),
    // Tomorrow, just before the day after begins.
    studied('w3', 'writing', { due: at('2026-10-14T03:59:00'), first: at('2026-10-01T09:00:00') }),
  ]);
  const plan = planSession(makeWords(4), cards, now, WRITING_ONLY);
  assert.equal(plan.next, null);
  assert.equal(plan.reviewedToday, 2);
  assert.equal(plan.laterToday, 1);
  assert.equal(plan.tomorrow, 2);
});

test('the words learned today are counted by the study day', () => {
  const now = at('2026-10-12T10:00:00');
  const words = makeWords(30).map((word, index) => (index < 5 ? { ...word, learnedAt: now - 10 * MINUTE } : word));
  assert.equal(planSession(words, new Map(), now, WRITING_ONLY).learnedToday, 5);
  // The next morning the count starts again.
  assert.equal(planSession(words, new Map(), at('2026-10-13T08:00:00'), WRITING_ONLY).learnedToday, 0);
  // A session that runs past midnight still belongs to the same study day.
  assert.equal(planSession(words, new Map(), at('2026-10-13T01:00:00'), WRITING_ONLY).learnedToday, 5);
});

test("a word's cards are introduced in order and kept apart", () => {
  const now = at('2026-10-12T10:00:00');
  const words = makeWords(1);
  // The meaning card was studied a minute ago and comes back in ten.
  const cards = new Map([
    studied('w0', 'meaning', { due: now + 10 * MINUTE, first: now - MINUTE }),
  ]);
  const soon = planSession(words, cards, now, ALL_TYPES);
  // The pinyin card is next in line, but held back for now.
  assert.equal(soon.next, null);
  assert.equal(soon.nextDueAt, now - MINUTE + SIBLING_GAP_MS);
  assert.equal(soon.newCardCount, 3);

  const later = planSession(words, cards, now + 5 * MINUTE, ALL_TYPES);
  assert.equal(later.next.type, 'pinyin');
  assert.equal(later.next.card, null);
});

test('each word starts at a different kind of card, going round by its order', () => {
  const types = ['meaning', 'pinyin', 'tone', 'writing'];
  assert.deepEqual(startingTypeFirst({ order: 0 }, types), types);
  assert.deepEqual(startingTypeFirst({ order: 1 }, types), ['pinyin', 'tone', 'writing', 'meaning']);
  assert.deepEqual(startingTypeFirst({ order: 6 }, types), ['tone', 'writing', 'meaning', 'pinyin']);
  // A word put first has a negative order.
  assert.deepEqual(startingTypeFirst({ order: -1 }, types), ['writing', 'meaning', 'pinyin', 'tone']);
  // Fewer kinds (no tone card, say): round those.
  assert.deepEqual(startingTypeFirst({ order: 4 }, ['meaning', 'writing']), ['meaning', 'writing']);
  assert.deepEqual(startingTypeFirst({ order: 5 }, ['meaning', 'writing']), ['writing', 'meaning']);
  assert.deepEqual(startingTypeFirst({ order: 3 }, []), []);
});

test('the first Review after learning a few words mixes kinds of card (tester 3)', () => {
  let now = at('2026-10-12T10:00:00');
  const words = makeWords(4).map((word) => ({ ...word, learnedAt: now - MINUTE }));
  const cards = new Map();
  const shown = [];
  // Answer whatever comes next, ten seconds each, until nothing is ready.
  for (let plan = planSession(words, cards, now, ALL_TYPES); plan.next; plan = planSession(words, cards, now, ALL_TYPES)) {
    shown.push(`${plan.next.word.id} ${plan.next.type}`);
    cards.set(cardId(plan.next.word.id, plan.next.type), { due: now + 10 * MINUTE, firstReviewedAt: now, lastReviewedAt: now });
    now += 10 * 1000;
  }
  assert.deepEqual(shown, ['w0 meaning', 'w1 pinyin', 'w2 tone', 'w3 writing']);

  // Then each word's next kind, once the same-word gap is over; meanwhile
  // the plan says it is that gap that holds them back.
  const waiting = planSession(words, cards, now, ALL_TYPES);
  assert.equal(waiting.nextHeldBack, true);
  assert.equal(waiting.nextDueAt, at('2026-10-12T10:00:00') + SIBLING_GAP_MS);
  const later = planSession(words, cards, at('2026-10-12T10:00:00') + SIBLING_GAP_MS, ALL_TYPES);
  assert.deepEqual([later.next.word.id, later.next.type], ['w0', 'pinyin']);
});

// Found missing by planting bugs on purpose (scripts/plant-bugs.js).
test('a card due, or a gap over, at this very moment is ready, and a word offers one new card at a time', () => {
  const now = at('2026-10-12T10:00:00');
  const old = now - 3 * DAY;
  const dueNow = new Map([studied('w0', 'writing', { due: now, first: old })]);
  assert.equal(planSession(makeWords(1), dueNow, now, WRITING_ONLY).dueCount, 1);
  assert.equal(planSession(makeWords(1), dueNow, now - 1, WRITING_ONLY).dueCount, 0);
  // Learned, nothing studied yet: four new cards, the first on offer.
  const learned = makeWords(1).map((word) => ({ ...word, learnedAt: now - DAY }));
  const plan = planSession(learned, new Map(), now, ALL_TYPES);
  assert.equal(plan.newCardCount, 4);
  assert.equal(plan.cardsByWord.get('w0'), 4);
  // One answered: the next waits for the gap, and is what comes next.
  const [first] = [plan.next.type];
  const cards = new Map([[cardId('w0', first), { due: now + 3 * DAY, firstReviewedAt: now, lastReviewedAt: now }]]);
  const waiting = planSession(learned, cards, now + SIBLING_GAP_MS - 1, ALL_TYPES);
  assert.equal(waiting.next, null);
  assert.equal(waiting.nextDueAt, now + SIBLING_GAP_MS);
  assert.equal(waiting.nextHeldBack, true);
  assert.equal(planSession(learned, cards, now + SIBLING_GAP_MS, ALL_TYPES).next.word.id, 'w0');
});

test('nothing is said to be held back when the next card is simply not due', () => {
  const now = at('2026-10-12T10:00:00');
  const old = now - 3 * DAY;
  // Every card studied long ago, the next due tomorrow.
  const cards = new Map(CARD_TYPES.map((type) => studied('w0', type, { due: now + DAY, first: old })));
  const plan = planSession(makeWords(1), cards, now, ALL_TYPES);
  assert.equal(plan.next, null);
  assert.equal(plan.nextDueAt, now + DAY);
  assert.equal(plan.nextHeldBack, false);
});

test('a due card waits while another card of its word was just reviewed', () => {
  const now = at('2026-10-12T10:00:00');
  const old = now - 3 * DAY;
  const cards = new Map([
    studied('w0', 'meaning', { due: now - MINUTE, first: old, last: old }),
    studied('w0', 'writing', { due: now + 2 * DAY, first: old, last: now - MINUTE }),
  ]);
  const plan = planSession(makeWords(1), cards, now, ALL_TYPES);
  assert.equal(plan.dueCount, 0);
  // A card is not held back by its own review, only by its siblings'.
  const own = new Map([studied('w0', 'meaning', { due: now - MINUTE, first: old, last: now - 2 * MINUTE })]);
  assert.equal(planSession(makeWords(1), own, now, { ...ALL_TYPES, enabledTypes: ['meaning'] }).dueCount, 1);
});

test('a sentence and the word in its gap hold each other back too', () => {
  const now = at('2026-11-16T10:00:00');
  const old = now - 3 * DAY;
  const word = { id: '我們|wo3men5', traditional: '我們', simplified: '我们', order: 0, learnedAt: old };
  const sentence = {
    id: '我們是學生。|sentence',
    kind: 'sentence',
    traditional: '我們是學生。',
    simplified: '我们是学生。',
    cloze: { traditional: '我們', simplified: '我们' },
    order: 1,
    learnedAt: old,
  };
  const other = { ...sentence, id: '他是老師。|sentence', traditional: '他是老師。', cloze: { traditional: '他', simplified: '他' } };
  const options = { ...ALL_TYPES, enabledTypes: ['meaning'] };
  // The word was just reviewed: its sentence waits, another sentence doesn't.
  const cards = new Map([
    studied(word.id, 'meaning', { due: now + DAY, first: old, last: now - MINUTE }),
    studied(sentence.id, 'meaning', { due: now - MINUTE, first: old }),
    studied(other.id, 'meaning', { due: now - MINUTE, first: old }),
  ]);
  const plan = planSession([word, sentence, other], cards, now, options);
  assert.equal(plan.dueCount, 1);
  assert.equal(plan.next.word.id, other.id);
  assert.equal(planSession([word, sentence], cards, now, options).nextDueAt, now - MINUTE + SIBLING_GAP_MS);
  // And the other way round.
  const back = new Map([
    studied(word.id, 'meaning', { due: now - MINUTE, first: old }),
    studied(sentence.id, 'meaning', { due: now + DAY, first: old, last: now - MINUTE }),
  ]);
  assert.equal(planSession([word, sentence], back, now, options).dueCount, 0);
  assert.equal(planSession([word, sentence], back, now + 3 * MINUTE, options).dueCount, 1);
});

test('words that only have writing cards get their other cards as new', () => {
  const now = at('2026-10-12T10:00:00');
  const old = now - 3 * DAY;
  const cards = new Map([studied('w0', 'writing', { due: now + 2 * DAY, first: old })]);
  const plan = planSession(makeWords(1), cards, now, { ...ALL_TYPES, newWordsPerDay: 0 });
  // Not limited by new words per day: the word is not new.
  assert.equal(plan.next.type, 'meaning');
  assert.equal(plan.newCardCount, 3);
});

test("counts each word's due and new cards, for the deck chooser's counts", () => {
  const now = at('2026-10-12T10:00:00');
  const old = now - 3 * DAY;
  const cards = new Map([
    studied('w0', 'meaning', { due: now - MINUTE, first: old, last: old }),
    studied('w0', 'writing', { due: now + 2 * DAY, first: old, last: old }),
  ]);
  const words = makeWords(1);
  const plan = planSession(words, cards, now, ALL_TYPES);
  // The meaning card due, and pinyin and tone new; writing is not due yet.
  assert.equal(plan.dueCount + plan.newCardCount, 3);
  assert.deepEqual([...plan.cardsByWord], [[words[0].id, 3]]);
});

test('card types that are switched off never appear', () => {
  const now = at('2026-10-12T10:00:00');
  const old = now - 3 * DAY;
  const cards = new Map([studied('w0', 'tone', { due: now - MINUTE, first: old })]);
  const options = { newWordsPerDay: 5, enabledTypes: ['writing', 'meaning'] };
  const plan = planSession(makeWords(2), cards, now, options);
  assert.equal(plan.dueCount, 0); // the due tone card is ignored
  assert.equal(plan.next.type, 'meaning');
  assert.equal(plan.next.word.id, 'w0');
  // A word that can't have a kind of card skips it.
  const noMeaning = { ...options, catalog: { hasCardType: (word, type) => type !== 'meaning' } };
  assert.equal(planSession(makeWords(2), cards, now, noMeaning).next.type, 'writing');
});

test('cards saved before lastReviewedAt existed still hold their siblings back', () => {
  const now = at('2026-10-12T10:00:00');
  const cards = new Map([
    [
      cardId('w0', 'writing'),
      {
        due: now + DAY,
        firstReviewedAt: now - DAY,
        fsrsState: { last_review: new Date(now - MINUTE).toISOString() },
      },
    ],
  ]);
  const plan = planSession(makeWords(1), cards, now, ALL_TYPES);
  assert.equal(plan.next, null);
  assert.equal(plan.nextDueAt, now - MINUTE + SIBLING_GAP_MS);
});

test('a neutral tone is accepted where the dictionary or the owner allows it', () => {
  // The dictionary also has zhi1dao5 for 知道: accepted, as a variant.
  assert.deepEqual(toneAnswers(['知', '道'], 'zhi1dao4', null, toneTable)[1], {
    syllable: 'dao4',
    tones: [4],
    variantTones: [5],
  });
  assert.deepEqual(toneAnswers(['知', '道'], 'zhi1dao4', null, toneTable)[0].variantTones, []);
  // It has none for 學校 or 星期, so neutral is wrong there ...
  assert.ok(!toneAnswers(['學', '校'], 'xue2xiao4', null, toneTable)[1].variantTones.includes(5));
  assert.ok(!toneAnswers(['星', '期'], 'xing1qi1', null, toneTable)[1].variantTones.includes(5));
  // ... until the owner adds the reading to the word; then it is simply right.
  const week = toneAnswers(['星', '期'], 'xing1qi1', null, toneTable, true, 'xing1qi5');
  assert.deepEqual(week[1].tones, [1, 5]);
  assert.equal(week[1].syllable, 'qi1');
  // A reading that does not fit the characters is ignored.
  assert.deepEqual(toneAnswers(['星', '期'], 'xing1qi1', null, toneTable, true, 'xing1')[1].tones, [1]);
  // A table from before neutralWords existed still works.
  const { neutralWords, ...oldTable } = toneTable;
  assert.deepEqual(toneAnswers(['知', '道'], 'zhi1dao4', null, oldTable)[1].variantTones, []);
});

test('the lesson for a new word starts with its tones only where that makes sense', () => {
  assert.deepEqual(lessonSteps({ toneCardsOn: true, canHaveToneCard: true }), ['tone', 'trace', 'outline', 'test']);
  assert.deepEqual(lessonSteps({ toneCardsOn: false, canHaveToneCard: true }), ['trace', 'outline', 'test']);
  assert.deepEqual(lessonSteps({ toneCardsOn: true, canHaveToneCard: false }), ['trace', 'outline', 'test']);
  // A word that is new altogether is looked at first.
  assert.deepEqual(lessonSteps({ newWord: true, toneCardsOn: true, canHaveToneCard: true }), ['meet', 'tone', 'trace', 'outline', 'test']);
  // Without writing cards the lesson ends before the writing.
  assert.deepEqual(lessonSteps({ newWord: true, toneCardsOn: true, canHaveToneCard: true, canBeWritten: false }), ['meet', 'tone']);
});

// ---- Writing cards per script ----

// Words written differently in the two scripts, and one written the same.
const STUDY = { id: '學習|xue2xi2', traditional: '學習', simplified: '学习', order: 0 };
const BOOK = { id: '書|shu1', traditional: '書', simplified: '书', order: 1 };
const HELLO = { id: '你好|ni3hao3', traditional: '你好', simplified: '你好', order: 2 };
const TREE = { id: '樹|shu4', traditional: '樹', simplified: '树', order: 3 };

test('only the writing card of a word that differs is kept per script', () => {
  assert.equal(cardIdFor(STUDY, 'writing', 'traditional'), '學習|xue2xi2#writing');
  assert.equal(cardIdFor(STUDY, 'writing', 'simplified'), '學習|xue2xi2#writing#simplified');
  assert.equal(cardIdFor(STUDY, 'meaning', 'simplified'), '學習|xue2xi2#meaning');
  assert.equal(cardIdFor(HELLO, 'writing', 'simplified'), '你好|ni3hao3#writing');
  // Five, and the meaning, pinyin and tone cards for reading it in either
  // script (otherScriptCardId).
  assert.equal(allCardIds(STUDY).length, 11);
  assert.equal(allCardIds(HELLO).length, 4);
});

test("a word's card IDs are worked out once, and again when its forms change", () => {
  const word = { ...STUDY };
  const ids = allCardIds(word);
  assert.equal(allCardIds(word), ids, 'the same list, kept');
  assert.ok(Object.isFrozen(ids), 'shared, so it cannot be changed');
  // A word changed in place gets its new IDs, not the kept ones.
  word.simplified = word.traditional;
  assert.equal(allCardIds(word).length, 4);
  word.id = '學|xue2';
  assert.ok(allCardIds(word).every((id) => id.startsWith('學|xue2#')));
});

test('a card in the other script has an ID of its own, but writing is per script anyway', () => {
  assert.equal(otherScriptCardId(STUDY, 'meaning', 'simplified'), '學習|xue2xi2#meaning#in-simplified');
  assert.equal(otherScriptCardId(STUDY, 'pinyin', 'traditional'), '學習|xue2xi2#pinyin#in-traditional');
  assert.equal(otherScriptCardId(STUDY, 'writing', 'simplified'), cardIdFor(STUDY, 'writing', 'simplified'));
  for (const type of CARD_TYPES) {
    assert.ok(allCardIds(STUDY).includes(otherScriptCardId(STUDY, type, 'simplified')), type);
  }
});

test("a word's cards in the other script come after its own, marked with their script", () => {
  const now = at('2026-10-12T10:00:00');
  const later = now + 30 * DAY;
  // 學習 known in traditional, every card; its forms in simplified just learned.
  const cards = new Map(
    CARD_TYPES.map((type) => [
      cardIdFor(STUDY, type, 'traditional'),
      { due: later, firstReviewedAt: now - 30 * DAY, lastReviewedAt: now - DAY },
    ]),
  );
  const otherCardsOf = (word) => (word === STUDY ? { script: 'simplified', types: ['meaning', 'pinyin'] } : null);
  const options = { ...ALL_TYPES, catalog: { scriptOf: () => 'traditional', otherCardsOf } };
  const plan = planSession([STUDY], cards, now, options);
  assert.deepEqual(
    [plan.next.word, plan.next.type, plan.next.card, plan.next.script, plan.next.other],
    [STUDY, 'meaning', null, 'simplified', true],
  );
  assert.equal(plan.newCardCount, 2);
  // Once that one is studied, the pinyin card waits a few minutes, as a
  // word's cards always do, then comes.
  cards.set(otherScriptCardId(STUDY, 'meaning', 'simplified'), { due: later, firstReviewedAt: now, lastReviewedAt: now });
  assert.equal(planSession([STUDY], cards, now, options).next, null);
  const after = planSession([STUDY], cards, now + SIBLING_GAP_MS, options);
  assert.deepEqual([after.next.type, after.next.script], ['pinyin', 'simplified']);
  // Due like any card.
  cards.set(otherScriptCardId(STUDY, 'pinyin', 'simplified'), { due: now + DAY, firstReviewedAt: now, lastReviewedAt: now });
  const due = planSession([STUDY], cards, now + 2 * DAY, options);
  assert.deepEqual([due.next.type, due.next.other, due.dueCount], ['pinyin', true, 1]);
  // Without otherCardsOf, as before.
  assert.equal(planSession([STUDY], cards, now + 2 * DAY, { ...ALL_TYPES, catalog: { scriptOf: () => 'traditional' } }).next, null);
  // Practice at the end of Review has them too, marked the same way.
  const practice = practiceCards([STUDY], cards, now, { which: 'today', catalog: { scriptOf: () => 'traditional', otherCardsOf } });
  assert.deepEqual(
    practice.map((entry) => [entry.type, entry.other ?? false, entry.script ?? null]),
    [['meaning', true, 'simplified'], ['pinyin', true, 'simplified']],
  );
});

test('after switching script, writing is learned again and the rest carries over', () => {
  const now = at('2026-10-12T10:00:00');
  const old = now - 30 * DAY;
  const later = now + 30 * DAY;
  // Everything was studied in simplified; 書 was learned before 學習.
  const known = (word, type, first) => [
    cardIdFor(word, type, 'simplified'),
    { due: later, firstReviewedAt: first, lastReviewedAt: first },
  ];
  const cards = new Map(
    [[STUDY, old], [BOOK, old - DAY], [HELLO, old]].flatMap(([word, first]) =>
      CARD_TYPES.map((type) => known(word, type, first)),
    ),
  );
  const words = [STUDY, BOOK, HELLO, TREE];
  const inSimplified = { ...ALL_TYPES, catalog: { scriptOf: () => 'simplified' } };
  const inTraditional = { ...ALL_TYPES, catalog: { scriptOf: () => 'traditional' } };

  // In simplified nothing is due. (樹 has not been learned at all; that is
  // for the Learn tab.)
  const before = planSession(words, cards, now, inSimplified);
  assert.equal(before.next, null);
  assert.equal(before.newWordsLeftToday, 0);
  assert.equal(before.waitingCount, 1);

  // In traditional the two words that differ are to be written again, the
  // one learned first coming first and both before the word never seen.
  const after = planSession(words, cards, now, inTraditional);
  assert.equal(after.dueCount, 0); // meaning, pinyin and tone keep their schedule
  assert.deepEqual([after.next.word, after.next.type, after.next.card], [BOOK, 'writing', null]);
  assert.equal(after.newWordsLeftToday, 2);
  assert.equal(after.newCardCount, 0);

  // They count toward the day's new words: with a limit of 1, one written
  // today leaves nothing more for today.
  cards.set(cardIdFor(BOOK, 'writing', 'traditional'), { due: later, firstReviewedAt: now - MINUTE, lastReviewedAt: now - MINUTE });
  const limited = planSession(words, cards, now, { ...inTraditional, newWordsPerDay: 1 });
  assert.equal(limited.next, null);
  assert.equal(limited.newWordsLeftToday, 0);
  // With room left, 學習 follows.
  const more = planSession(words, cards, now, inTraditional);
  assert.deepEqual([more.next.word, more.next.type], [STUDY, 'writing']);
  assert.equal(more.newWordsLeftToday, 1);

  // Back in simplified, the old progress is all still there.
  assert.equal(planSession(words, cards, now, inSimplified).next, null);
});

test('a word can be studied in a script of its own', () => {
  const now = at('2026-10-12T10:00:00');
  const cards = new Map([
    [cardIdFor(STUDY, 'writing', 'simplified'), { due: now - MINUTE, firstReviewedAt: now - DAY, lastReviewedAt: now - DAY }],
  ]);
  const scriptOf = (word) => (word === STUDY ? 'simplified' : 'traditional');
  const plan = planSession([STUDY, BOOK], cards, now, { ...WRITING_ONLY, catalog: { scriptOf } });
  assert.equal(plan.next.card, cards.get(cardIdFor(STUDY, 'writing', 'simplified')));
});

test('cards under a plain ID that were learned in simplified are found', () => {
  const card = (id) => ({ id });
  const review = (cardId, time, script) => ({ cardId, time, script });
  const cards = [card('學習|xue2xi2#writing'), card('學習|xue2xi2#meaning'), card('書|shu1#writing'), card('你好|ni3hao3#writing')];
  const reviews = [
    // Latest review in simplified: to be moved.
    review('學習|xue2xi2#writing', 1, 'traditional'),
    review('學習|xue2xi2#writing', 2, 'simplified'),
    review('學習|xue2xi2#meaning', 2, 'simplified'),
    // Latest review in traditional: stays.
    review('書|shu1#writing', 5, 'simplified'),
    review('書|shu1#writing', 9, 'traditional'),
    review('你好|ni3hao3#writing', 2, 'simplified'),
  ];
  assert.deepEqual(cardsLearnedInSimplified([STUDY, BOOK, HELLO], cards, reviews), [
    { from: '學習|xue2xi2#writing', to: '學習|xue2xi2#writing#simplified' },
  ]);
  // Not if there is a simplified card already.
  cards.push(card('學習|xue2xi2#writing#simplified'));
  assert.deepEqual(cardsLearnedInSimplified([STUDY, BOOK, HELLO], cards, reviews), []);
});

// ---- Tones ----

test('pinyin is split into one syllable per character', () => {
  assert.deepEqual(splitSyllables('xue2xiao4'), ['xue2', 'xiao4']);
  assert.deepEqual(splitSyllables("nv3'er2"), ['nv3', 'er2']);
  assert.deepEqual(splitSyllables('tiao4 wu3'), ['tiao4', 'wu3']);
  assert.deepEqual(splitSyllables('yi1dian3r5'), ['yi1', 'dian3', 'r5']);
  assert.deepEqual(splitSyllables('Zhong1guo2'), ['zhong1', 'guo2']);
});

test('tone answers line up with the characters', () => {
  assert.deepEqual(toneAnswers(['學', '校'], 'xue2xiao4', null, null), [
    { syllable: 'xue2', tones: [2], variantTones: [] },
    { syllable: 'xiao4', tones: [4], variantTones: [] },
  ]);
  // Several listed readings: any of their tones is simply right.
  assert.deepEqual(toneAnswers(['扇'], 'shan1, shan4', null, null)[0].tones, [1, 4]);
  // A reading that doesn't fit the characters is left out; if none fits,
  // there is no tone card.
  const erhua = toneAnswers(['一', '點', '兒'], 'yi1dian3r5, yi1dianr3', null, null);
  assert.deepEqual(erhua.map((answer) => answer.syllable), ['yi1', 'dian3', 'r5']);
  assert.equal(toneAnswers(['一', '點', '兒'], 'yi1dianr3', null, null), null);
  assert.equal(toneAnswers(['學', '校'], '', null, null), null);
});

test('the spoken tone of 一 and 不 is right too', () => {
  assert.deepEqual(toneAnswers(['一', '些'], 'yi1xie1', null, null)[0].tones, [1, 4]);
  assert.deepEqual(toneAnswers(['一', '個'], 'yi1ge4', null, null)[0].tones, [1, 2]);
  assert.deepEqual(toneAnswers(['不', '是'], 'bu4shi4', null, null)[0].tones, [4, 2]);
  // Not as a number, nor before a neutral tone.
  assert.deepEqual(toneAnswers(['第', '一'], 'di4yi1', null, null)[1].tones, [1]);
  assert.deepEqual(toneAnswers(['十', '一'], 'shi2yi1', null, null)[1].tones, [1]);
  // The third tone before a third is not written, so not accepted.
  assert.deepEqual(toneAnswers(['你', '好'], 'ni3hao3', null, null)[0].tones, [3]);
});

test('一 and 不 are written in the tone they are spoken in, nothing else', () => {
  const written = (numbered, word) => showReading(numbered, Array.from(word));
  assert.equal(written('bu4shi4', '不是'), 'búshì');
  assert.equal(written('bu4hao3', '不好'), 'bùhǎo');
  assert.equal(written('yi1ge4', '一個'), 'yígè');
  assert.equal(written('yi1tian1', '一天'), 'yìtiān');
  // A number read out, and 一 at the end, keep yī.
  assert.equal(written('di4yi1', '第一'), 'dìyī');
  assert.equal(written('shi2yi1', '十一'), 'shíyī');
  // The third tone before a third is not written.
  assert.equal(written('ni3hao3', '你好'), 'nǐhǎo');
  assert.equal(written('yi1dian3r5', '一點兒'), 'yìdiǎnr');
  // Each listed reading on its own; a reading that doesn't line up stays.
  assert.equal(written('yi1dian3r5', '一點'), 'yīdiǎnr');
  assert.equal(written('yi1yang4, yi1yang5', '一樣'), 'yíyàng, yīyang');
  // Without the characters, as stored.
  assert.equal(showReading('bu4shi4'), 'bùshì');
  // On a card: from readingsFor, both regions' readings.
  assert.equal(describeReading(readingsFor({ traditional: '不要', pinyin: 'bu4yao4' }, 'mainland', null)).main, 'búyào');
});

test('the pronunciation setting decides which reading is expected', () => {
  const week = { traditional: '星期', pinyin: 'xing1qi1', pinyinTaiwan: 'xing1qi2' };
  assert.deepEqual(readingsFor(week, 'mainland', null), {
    primary: 'xing1qi1',
    other: 'xing1qi2',
    otherLabel: 'Taiwan',
    chars: ['星', '期'],
  });
  assert.deepEqual(readingsFor(week, 'taiwan', null), {
    primary: 'xing1qi2',
    other: 'xing1qi1',
    otherLabel: 'mainland',
    chars: ['星', '期'],
  });
  // A word with no Taiwan reading listed is the same under both settings.
  const school = { traditional: '學校', pinyin: 'xue2xiao4' };
  assert.equal(readingsFor(school, 'taiwan', toneTable).primary, 'xue2xiao4');
  assert.equal(readingsFor(school, 'taiwan', toneTable).other, null);
  // The tone table supplies Taiwan readings for words that don't list one.
  const garbage = { traditional: '垃圾', pinyin: 'la1ji1' };
  assert.equal(readingsFor(garbage, 'taiwan', toneTable).primary, 'le4se4');
  assert.equal(readingsFor(garbage, 'mainland', toneTable).other, 'le4se4');
  // Someone learning mainland pronunciation only is never shown a Taiwan reading.
  assert.deepEqual(readingsFor(week, 'mainlandOnly', toneTable), { primary: 'xing1qi1', other: null, otherLabel: null, chars: ['星', '期'] });
  assert.equal(readingsFor(garbage, 'mainlandOnly', toneTable).other, null);
});

test("the other region's tone is accepted as a variant", () => {
  // Expecting the mainland reading, the Taiwan tone is a variant, and the
  // other way round.
  assert.deepEqual(toneAnswers(['星', '期'], 'xing1qi1', 'xing1qi2', null)[1], {
    syllable: 'qi1',
    tones: [1],
    variantTones: [2],
  });
  assert.deepEqual(toneAnswers(['星', '期'], 'xing1qi2', 'xing1qi1', null)[1], {
    syllable: 'qi2',
    tones: [2],
    variantTones: [1],
  });
  // A tone in neither reading is not accepted at all.
  const answer = toneAnswers(['星', '期'], 'xing1qi1', 'xing1qi2', toneTable)[1];
  assert.ok(!answer.tones.includes(4) && !answer.variantTones.includes(4));
});

test('the tone table adds regional and neutral-tone variants', () => {
  // 期 is qī on the mainland and qí in Taiwan, even where the word itself
  // lists no Taiwan reading.
  assert.deepEqual(toneAnswers(['日', '期'], 'ri4qi1', null, toneTable)[1].variantTones, [2]);
  // ... unless only one region's pronunciation is being learned.
  assert.deepEqual(toneAnswers(['日', '期'], 'ri4qi1', null, toneTable, false)[1].variantTones, []);
  // Where the list says neutral, the character's own tone is accepted too.
  assert.deepEqual(toneAnswers(['朋', '友'], 'peng2you5', null, toneTable)[1], {
    syllable: 'you5',
    tones: [5],
    variantTones: [3],
  });
  // A full tone in the list is not loosened to neutral.
  assert.deepEqual(toneAnswers(['學', '校'], 'xue2xiao4', null, toneTable)[1].variantTones, []);
  // Without the table, only the listed tone counts.
  assert.deepEqual(toneAnswers(['朋', '友'], 'peng2you5', null, null)[1].variantTones, []);
});

test('every word in the test word list can have a tone card, under both settings', () => {
  const words = parseWordList(fs.readFileSync('tests/words.tsv', 'utf8'));
  let withTaiwanReading = 0;
  for (const word of words) {
    const chars = Array.from(word.traditional);
    for (const pronunciation of ['mainland', 'taiwan']) {
      const { primary, other } = readingsFor(word, pronunciation, toneTable);
      assert.ok(toneAnswers(chars, primary, other, toneTable), `${word.traditional} (${pronunciation})`);
    }
    if (word.pinyinTaiwan) {
      withTaiwanReading += 1;
    }
  }
  assert.ok(withTaiwanReading >= 10);
});

test('a character is missed after a hint, peeking, or too many mistakes', () => {
  const clean = { mistakes: 0, strokes: 16, hintShown: false, peeked: false };
  assert.equal(judgeChar(clean), true);
  assert.equal(judgeChar({ ...clean, mistakes: 4 }), true);
  assert.equal(judgeChar({ ...clean, mistakes: 5 }), false);
  assert.equal(judgeChar({ ...clean, hintShown: true }), false);
  assert.equal(judgeChar({ ...clean, peeked: true }), false);
  // One slip is forgiven even on a character with very few strokes.
  assert.equal(judgeChar({ ...clean, strokes: 2, mistakes: 1 }), true);
  assert.equal(judgeChar({ ...clean, strokes: 2, mistakes: 2 }), false);
});

test('one missed character fails the word; mistakes within the allowance are Good', () => {
  assert.equal(suggestGrade({ passedPerChar: [true, true], suggestedPerChar: [true, true] }), GOOD);
  assert.equal(suggestGrade({ passedPerChar: [true, false], suggestedPerChar: [true, false] }), AGAIN);
  assert.equal(suggestGrade({ passedPerChar: [false, true, true], suggestedPerChar: [false, true, true] }), AGAIN);
  // Judged missed, counted as passed by the learner: Hard.
  assert.equal(suggestGrade({ passedPerChar: [true, true], suggestedPerChar: [false, true] }), HARD);
});

test('a hint counts as missed, or with the setting lets the word be Hard at best', () => {
  const hinted = { mistakes: 0, strokes: 8, hintShown: true, peeked: false };
  assert.equal(judgeChar({ ...hinted, hintCountsAs: 'missed' }), false);
  assert.equal(judgeChar({ ...hinted, hintCountsAs: 'hard' }), true);
  // Peeking still counts as missed either way.
  assert.equal(judgeChar({ ...hinted, peeked: true, hintCountsAs: 'hard' }), false);
  assert.equal(suggestGrade({ passedPerChar: [true, true], hintPerChar: [false, true] }), HARD);
  assert.equal(suggestGrade({ passedPerChar: [true, true], hintPerChar: [false, false] }), GOOD);
});

test('intervals are described briefly', () => {
  assert.equal(formatInterval(20 * 1000), '<1m');
  assert.equal(formatInterval(10 * MINUTE), '10m');
  assert.equal(formatInterval(5 * 60 * MINUTE), '5h');
  assert.equal(formatInterval(3 * DAY), '3d');
  assert.equal(formatInterval(45 * DAY), '1.5mo');
  assert.equal(formatInterval(730 * DAY), '2y');
});

test('numbered pinyin is shown with tone marks', () => {
  assert.equal(formatPinyin('xue2xiao4'), 'xuéxiào');
  assert.equal(formatPinyin('wo3men5'), 'wǒmen');
  assert.equal(formatPinyin("nv3'er2"), "nǚ'ér");
  assert.equal(formatPinyin('lv4shi1'), 'lǜshī');
  assert.equal(formatPinyin('peng2you5'), 'péngyou');
  assert.equal(formatPinyin('shui4jiao4'), 'shuìjiào');
  assert.equal(formatPinyin('dui4bu5qi3'), 'duìbuqǐ');
  assert.equal(formatPinyin('shan1, shan4'), 'shān, shàn');
  assert.equal(formatPinyin('tiao4 wu3'), 'tiào wǔ');
  assert.equal(formatPinyin('yi1dian3r5'), 'yīdiǎnr');
  assert.equal(formatPinyin('Zhong1guo2'), 'Zhōngguó');
  assert.equal(formatPinyin('E2'), 'É');
  // Latin letters said by their names run into the next syllable, whose tone
  // it is (CC-CEDICT's AA制, A片, 阿Q正傳, 哆啦A夢).
  assert.equal(formatPinyin('AAzhi4'), 'AAzhì');
  assert.equal(formatPinyin('Apian4'), 'Apiàn');
  assert.equal(formatPinyin('A1QZheng4zhuan4'), 'ĀQZhèngzhuàn');
  assert.equal(formatPinyin("Duo1la1'Ameng4"), "Duōlā'Amèng");
  assert.equal(formatPinyin('Txu4'), 'Txù');
  // An odd reading that is no syllable keeps its mark where it was.
  assert.equal(formatPinyin('ging1'), 'gīng');
});

test('the test word list is well formed', () => {
  const words = parseWordList(fs.readFileSync('tests/words.tsv', 'utf8'));
  assert.ok(words.length >= 100);
  const ids = new Set(words.map(wordId));
  assert.equal(ids.size, words.length, 'two words share an ID');
  for (const word of words) {
    assert.equal(
      Array.from(word.simplified).length,
      Array.from(word.traditional).length,
      `${word.traditional}: the two scripts differ in length`,
    );
    assert.ok(word.pinyin && word.definition, `${word.traditional}: missing pinyin or definition`);
    for (const char of word.simplified + word.traditional) {
      const file = `node_modules/hanzi-writer-data/${char}.json`;
      assert.ok(fs.existsSync(file), `${word.traditional}: no stroke data for ${char}`);
    }
  }
});

test('a fifth column gives the Taiwan reading', () => {
  const words = parseWordList('星期\t星期\txing1qi1\tweek\txing1qi2\n学\t學\txue2\tto learn\n');
  assert.equal(words[0].pinyinTaiwan, 'xing1qi2');
  assert.equal('pinyinTaiwan' in words[1], false);
});

test('word list parsing skips incomplete lines', () => {
  const words = parseWordList('学\t學\txue2\tto learn\n\nbroken line\n校\t校\txiao4\tschool\n');
  assert.deepEqual(words.map((word) => word.traditional), ['學', '校']);
});

test('backups are checked before use', () => {
  const good = {
    format: 'hanzi-trainer-backup',
    version: 1,
    words: [{ id: 'a', traditional: '愛' }],
    cards: [],
    reviews: [],
    settings: [{ key: 'script', value: 'traditional' }],
  };
  assert.doesNotThrow(() => checkBackup(good));
  assert.throws(() => checkBackup({ hello: 'world' }), /not a backup from this app/);
  assert.throws(() => checkBackup({ ...good, version: 99 }), /format version 99/);
  assert.throws(() => checkBackup({ ...good, cards: undefined }), /"cards" is missing/);
  assert.throws(() => checkBackup({ ...good, words: [{ name: 'no id' }] }), /has no id/);
  // The current version also has the removed words and the decks.
  const current = { ...good, version: 2, removed: [{ id: 'b', removedAt: 1 }], decks: [{ id: 'hsk-3.0' }] };
  assert.doesNotThrow(() => checkBackup(current));
  assert.throws(() => checkBackup({ ...current, decks: undefined }), /"decks" is missing/);
});

test('the Taiwan-form stroke data is well formed', () => {
  const lines = fs
    .readFileSync('data/animcjk/graphicsZhHant.txt', 'utf8')
    .split('\n')
    .filter((line) => line.trim() !== '');
  assert.ok(lines.length >= 1000);
  for (const line of lines) {
    const entry = JSON.parse(line);
    assert.equal(Array.from(entry.character).length, 1);
    assert.ok(entry.strokes.length > 0, `${entry.character}: no strokes`);
    assert.equal(entry.strokes.length, entry.medians.length, `${entry.character}: strokes and medians differ`);
  }
  // The reason this data is here: 為 in its Taiwan form has 9 strokes.
  const wei = lines.map((line) => JSON.parse(line)).find((entry) => entry.character === '為');
  assert.equal(wei.strokes.length, 9);
});

test('practice at the end of Review: today\'s cards, missed first, or all, the most likely forgotten first', () => {
  const now = at('2026-10-12T22:00:00');
  const card = (wordId, type, last, chance) => {
    const [id, fields] = studied(wordId, type, { due: now + DAY, first: at('2026-10-01T09:00:00'), last });
    return [id, { ...fields, id, chance }];
  };
  const cards = new Map([
    card('w0', 'writing', at('2026-10-12T09:00:00'), 0.9),
    card('w1', 'writing', at('2026-10-12T10:00:00'), 0.5),
    card('w1', 'meaning', at('2026-10-12T11:00:00'), 0.95),
    // Yesterday's.
    card('w2', 'writing', at('2026-10-11T20:00:00'), 0.7),
  ]);
  const words = makeWords(4);
  const options = { retrievability: (entry) => entry.chance };
  const names = (list) => list.map((entry) => `${entry.word.id} ${entry.type}`);

  const today = practiceCards(words, cards, now, { ...options, which: 'today', missedToday: new Set([cardId('w1', 'meaning')]) });
  assert.deepEqual(names(today), ['w1 meaning', 'w0 writing', 'w1 writing']);
  // w3 has no cards; a kind switched off or suspended is left out.
  const all = practiceCards(words, cards, now, { ...options, which: 'all', catalog: { hasCardType: (word, type) => type === 'writing' } });
  assert.deepEqual(names(all), ['w1 writing', 'w2 writing', 'w0 writing']);
});
