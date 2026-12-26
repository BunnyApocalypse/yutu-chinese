// Streaks: how many study days in a row the learner has studied enough.
//
// Nothing is stored for them: the streak is worked out each time from the
// reviews (every review is kept, with its time) and from when each word was
// learned (`learnedAt`). So combining backups and importing from Anki carry
// it over by themselves, and it can't get out of step with the history.
//
// The owner's choices (2026-10-19):
// - A day counts once enough was studied: by default 10 cards reviewed or
//   2 words learned, whichever comes first. Both numbers are settings, and
//   streaks can be switched off ("all nudges should be able to be turned
//   off").
// - A missed day breaks the streak; the best one is kept and shown.
// - A day is a study day, starting at 4:00 as everywhere else (session.js).
//
// Marking a word as known ("I know this word") is not studying: its reviews
// and the `learnedAt` it sets don't count.

import { startOfStudyDay } from './session.js';
import { learnedWhenAdded } from './sentences.js';
import { t } from './text.js';

export const DEFAULT_STREAK_CARDS = 10;
export const DEFAULT_STREAK_WORDS = 2;
export const MAX_STREAK_CARDS = 500;
export const MAX_STREAK_WORDS = 50;

// A study day's name, such as "2026-10-19": the date on which it began.
export function studyDayKey(time) {
  const start = new Date(startOfStudyDay(time));
  const pad = (number) => String(number).padStart(2, '0');
  return `${start.getFullYear()}-${pad(start.getMonth() + 1)}-${pad(start.getDate())}`;
}

// studyDayKey for many times at once: a function time → day name that
// remembers what it found. Building a date for each of the owner's 190,000
// reviews, three times over, took about 5 s on the Progress tab at tablet
// speed (the speed review, 2026-12-03). Every time zone's offset from UTC,
// and every change of it (summer time), is a whole number of quarter hours,
// so a study day, which starts at 4:00 local time, always starts at a
// quarter hour: all the times within one quarter hour have the same day,
// worked out once. A new function for each count, so a learner who travels
// to another time zone is not given the days of the old one.
const QUARTER_HOUR = 15 * 60 * 1000;
export function studyDayKeys() {
  const known = new Map(); // quarter hours since 1970 → day name
  return (time) => {
    const quarter = Math.floor(time / QUARTER_HOUR);
    let key = known.get(quarter);
    if (key === undefined) {
      key = studyDayKey(quarter * QUARTER_HOUR);
      known.set(quarter, key);
    }
    return key;
  };
}

// The name of the study day before. (new Date(year, month, day) copes with
// the first of a month: day 0 is the last day of the month before.)
export function previousDayKey(key) {
  const [year, month, day] = key.split('-').map(Number);
  const before = new Date(year, month - 1, day - 1, 12);
  return studyDayKey(before.getTime());
}

// The name of the study day after.
export function nextDayKey(key) {
  const [year, month, day] = key.split('-').map(Number);
  const after = new Date(year, month - 1, day + 1, 12);
  return studyDayKey(after.getTime());
}

// What was studied on each day: day name → { cards, words }, how many
// different cards were reviewed and how many words were learned.
// reviews: { cardId, wordId, time, markedKnown } (other fields are ignored)
// words:   the words, for their `learnedAt`
export function studyByDay(reviews, words) {
  const days = studyDays();
  days.add(reviews);
  return days.byDay(words);
}

// studyByDay with the reviews given a part at a time: the review history
// groups them by day as it reads them (reviewHistory.js), in the pauses reading already has, so
// the first streak after startup doesn't have to go through them all at
// once (a block of 1.3 s at tablet speed with the owner's 190,000, which a
// tap had to wait for: the speed review, 2026-12-03).
//   add(reviews): groups more reviews
//   byDay(words): day name → { cards, words }, as studyByDay
export function studyDays() {
  const dayOf = studyDayKeys();
  const cards = new Map(); // day name → Set of card IDs
  // "wordId|time" of every word marked as known, to leave its learnedAt out.
  const markedKnown = new Set();
  return {
    add(reviews) {
      for (const review of reviews) {
        if (review.markedKnown) {
          markedKnown.add(`${review.wordId}|${review.time}`);
          continue;
        }
        const key = dayOf(review.time);
        if (!cards.has(key)) {
          cards.set(key, new Set());
        }
        cards.get(key).add(review.cardId);
      }
    },
    byDay(words) {
      const learned = new Map();
      for (const word of words) {
        // A sentence counts once learned in Learn, not one ready for Review as
        // it was added (learnedWhenAdded; the owner, 2026-11-22).
        if (word.learnedAt === undefined || markedKnown.has(`${word.id}|${word.learnedAt}`) || learnedWhenAdded(word)) {
          continue;
        }
        const key = dayOf(word.learnedAt);
        learned.set(key, (learned.get(key) || 0) + 1);
      }
      const days = new Map();
      for (const key of new Set([...cards.keys(), ...learned.keys()])) {
        days.set(key, { cards: cards.get(key)?.size || 0, words: learned.get(key) || 0 });
      }
      return days;
    },
  };
}

// True if a day's study is enough for the streak.
// goal: { cards, words }, from the settings
export function dayCounts(study, goal) {
  return Boolean(study) && (study.cards >= goal.cards || study.words >= goal.words);
}

// The streak as it stands at `now`:
//   current:  days in a row, up to today if today counts already, or up to
//             yesterday if it doesn't yet (today can still keep it going)
//   best:     the longest run ever, at least `current`
//   todayDone: true if today already counts
//   today:    what was studied today, { cards, words }
//   lastRun:  when current is 1 and today counts, how long the run before it
//             was (0 if none), so a new start can be told apart from a first
export function streakAt(days, now, goal) {
  const counted = new Set([...days.keys()].filter((key) => dayCounts(days.get(key), goal)));
  const runBack = (key) => {
    let length = 0;
    while (counted.has(key)) {
      length += 1;
      key = previousDayKey(key);
    }
    return length;
  };
  const todayKey = studyDayKey(now);
  const todayDone = counted.has(todayKey);
  const current = runBack(todayDone ? todayKey : previousDayKey(todayKey));
  // A run's length is counted back from its last day: a day whose next one
  // doesn't count. (Counting back from every day instead took a long time
  // with years of history, after every grade: 2026-10-24.)
  let best = current;
  let lastRun = 0;
  for (const key of counted) {
    if (!counted.has(nextDayKey(key))) {
      best = Math.max(best, runBack(key));
    }
  }
  if (todayDone && current === 1) {
    // The newest counted day before today.
    const earlier = [...counted].filter((key) => key < todayKey).sort();
    lastRun = earlier.length > 0 ? runBack(earlier[earlier.length - 1]) : 0;
  }
  return {
    current,
    best,
    todayDone,
    today: days.get(todayKey) || { cards: 0, words: 0 },
    lastRun,
  };
}

// The line about the streak at the end of Review, or '' for none.
export function streakLine(streak, goal) {
  if (streak.todayDone) {
    const best = streak.best > streak.current ? ` ${t('streak.best', { count: streak.best })}` : '';
    return t('streak.inARow', { count: streak.current }) + best;
  }
  const cardsLeft = goal.cards - streak.today.cards;
  const wordsLeft = goal.words - streak.today.words;
  // "more" only once something was studied today.
  const more = streak.today.cards > 0 || streak.today.words > 0;
  if (streak.current > 0) {
    return t('streak.toKeep', {
      count: streak.current,
      cards: t(more ? 'streak.reviewMoreCards' : 'streak.reviewCards', { count: cardsLeft }),
      words: t(more ? 'streak.learnMoreWords' : 'streak.learnWords', { count: wordsLeft }),
    });
  }
  return '';
}
