// The review history: the one copy of the past reviews held in memory, and
// what is worked out from them: the streak, when a card was last forgotten,
// which leeches are worked on today, what makes a leech one, and which cards
// were missed today. Review, the Words tab and the Progress tab all ask it.
//
// It holds, it does not save: whoever saves a review tells it (`add`,
// `correct`), as with the words and cards (studyData.js). Working things out
// happens in leeches.js and streak.js; what is here is when: each result is
// kept until the reviews change (`kept`, below), as the owner has 190,000.
//
// Nothing here knows what is on screen. Tested in tests/reviewHistory.test.js.

import {
  isLeech,
  isLeechAnswered,
  lastMisses,
  lastMissOf,
  lapsesOf,
  charResults,
  causeOfAnswer,
  leechesMissedToday,
  withinLeechBudget,
  countsTowardLeechBudget,
} from './leeches.js';
import { AGAIN, RELEARNING } from './scheduler.js';
import { startOfStudyDay, lastReviewOf } from './session.js';
import { studyByDay, studyDays, streakAt, studyDayKey } from './streak.js';

// "What are tones?" is offered until this many tone cards have been graded
// (newToTones, below).
const TONE_HELP_UNTIL = 3;

// What is held of a review; the rest is left out, there being so many. The
// grade is kept for practice, which takes cards missed today first, the
// duration for the Progress tab's time studied, and a writing review's
// verdicts made in the app, which say which character was missed, for a
// leech's cause (with the kind and script, for the Words tab's leeches):
// about 3,600 short lists in the owner's 191,000 reviews, 2026-12-04.
function heldOf({ id, cardId, wordId, type, script, time, markedKnown, grade, duration, passedPerChar }) {
  return {
    id,
    cardId,
    wordId,
    time,
    markedKnown,
    grade,
    duration,
    ...(type === 'writing' && Array.isArray(passedPerChar) ? { type, script, passedPerChar } : {}),
  };
}

// store: where the reviews are kept (db.js in the app, in memory in the tests):
//   readInParts(onPart): hands every review to onPart, some at a time
//   count():             a promise for how many there are
//   ofWord(wordId):      a promise for one word's
// data:        the words and cards in memory (studyData.js)
// getSettings: () → the settings (settings.js)
// now:         () → the time, another in the tests
export function createReviewHistory({ store, data, getSettings, now = Date.now }) {
  let reviews = [];
  // Raised at every change to `reviews`, so that what was worked out from
  // them can tell whether it still holds.
  let version = 0;
  let read = false;
  // The reading under way, or the last one.
  let reading = Promise.resolve();
  // The reviews saved or corrected while the reviews are being read, which
  // the reading may have missed; null when no reading is under way.
  let savedWhileReading = null;
  // Set when reviews held were changed elsewhere (outOfDate).
  let stale = false;
  // The look for reviews saved elsewhere (refresh).
  let checking = Promise.resolve();

  // Returns a function that gives what `workOut` does, worked out again only
  // when the reviews have changed since, or what `alsoOn` gives has.
  function kept(workOut, alsoOn = () => null) {
    let last = null; // { version, also, value }
    return () => {
      const also = alsoOn();
      if (last === null || last.version !== version || last.also !== also) {
        last = { version, also, value: workOut() };
      }
      return last.value;
    };
  }

  // Puts these reviews in place of the ones held under their IDs, or at the
  // end.
  function putInPlace(some) {
    const fresh = new Map(some.map((review) => [review.id, review]));
    for (let index = 0; index < reviews.length && fresh.size > 0; index++) {
      const { id } = reviews[index];
      if (fresh.has(id)) {
        reviews[index] = fresh.get(id);
        fresh.delete(id);
      }
    }
    for (const review of fresh.values()) {
      reviews.push(review);
    }
    version += 1;
  }

  // Reads the reviews in the background. Until a new reading is done, those
  // read before stand.
  function readAll() {
    const saved = [];
    savedWhileReading = saved;
    reading = (async () => {
      const all = [];
      // Grouped by study day as they are read, for the streak (readDays).
      const days = studyDays();
      const day = studyDayKey(now());
      await store.readInParts((part) => {
        const held = part.map(heldOf);
        all.push(...held);
        days.add(held);
      });
      if (savedWhileReading !== saved) {
        return; // a newer reading has begun
      }
      reviews = all;
      putInPlace(saved);
      savedWhileReading = null;
      readDays = { day, days };
      daysBefore = null;
      read = true;
    })();
  }

  // ---- The streak ----

  // The reviews grouped by study day as they were last read, so the first
  // count after startup has only today's left to do: going through all of
  // them at once was a 1.3 s block at tablet speed (the speed review,
  // 2026-12-03). Used only on the study day they were read: { day, days }.
  let readDays = null;
  // What was studied before today, counted once a day: counting all the
  // reviews after every grade took a moment the card couldn't be used in,
  // with years of history (2026-10-24). Counted afresh when the reviews are
  // read again, the only way the days before today can change (a
  // correction changes a grade, which no day depends on): { day, days }.
  let daysBefore = null;

  function studiedBefore(day, dayStart) {
    if (daysBefore?.day !== day) {
      const words = data.words().filter((word) => word.learnedAt < dayStart);
      const days =
        readDays?.day === day
          ? // Every review before today was there when they were read today.
            new Map([...readDays.days.byDay(words)].filter(([key]) => key < day))
          : studyByDay(reviews.filter((review) => review.time < dayStart), words);
      daysBefore = { day, days };
    }
    return daysBefore.days;
  }

  // ---- Leeches (leeches.js) ----

  const today = () => startOfStudyDay(now());
  const lapsesOfALeech = () => getSettings().leechLapses;

  const misses = kept(() => lastMisses(reviews));

  // When a card was last forgotten, for taming; null until the reviews are
  // first read: until then a card with enough lapses counts as a leech, as
  // before taming.
  function lastMiss(card) {
    return read && card ? lastMissOf(card, misses()) : null;
  }

  const cardIsLeech = (card) => isLeech(card, lapsesOfALeech(), lastMiss(card));

  // The daily leech budget (the owner, 2026-12-10). Only writing leeches are
  // counted and held back (countsTowardLeechBudget); other kinds come in the
  // usual order whatever the count.
  const missedOnceRead = kept(
    () =>
      leechesMissedToday(reviews, today(), (id) => {
        const card = data.cards().get(id);
        return countsTowardLeechBudget(card) && lapsesOf(card) >= lapsesOfALeech();
      }),
    () => `${today()}|${lapsesOfALeech()}`,
  );

  // The leeches missed today, in order. Until the reviews are first read,
  // from the cards: those forgotten today and not yet answered right again
  // (a leech missed and then got right earlier today is missed out until
  // then, which only lets one more through).
  function leechesMissed() {
    if (read) {
      return missedOnceRead();
    }
    return data
      .cardList()
      .filter(
        (card) =>
          countsTowardLeechBudget(card) &&
          card.fsrsState?.state === RELEARNING &&
          lastReviewOf(card) >= today() &&
          lapsesOf(card) >= lapsesOfALeech(),
      )
      .sort((a, b) => lastReviewOf(a) - lastReviewOf(b))
      .map((card) => card.id);
  }

  // How many leeches are worked on a day, or null with the setting off.
  const leechLimit = () => (getSettings().leechBudget ? getSettings().leechesPerDay : null);

  // Each character's results in the writing reviews, for a leech's cause.
  const resultsPerChar = kept(
    () => charResults(reviews, (id) => data.word(id)),
    () => data.words(),
  );

  // ---- Lists ----

  // A list of its own after every change, so that what is worked out from it
  // elsewhere can be kept by the list (leeches.js, the Words tab).
  const asList = kept(() => [...reviews]);

  // Once enough are counted it stays so, reviews never being deleted.
  let pastToneHelp = false;

  // Reads the reviews if they never were, or again if some were saved that
  // are not held: by an import, combining backups or "I know this word"
  // elsewhere. Reviews are never deleted, so then there are more of them than
  // are held. Reading them all after every change on the Decks tab made
  // adding a sentence take seconds on a tablet (2026-11-06).
  //
  // One check at a time, each after the reading before it is done: on a
  // tablet the reading at startup can still be under way when a sentence is
  // added, and a reading begun beside it doubled the work.
  //
  // Returns a promise for when it is done.
  function refresh() {
    checking = checking
      .catch(() => {})
      .then(async () => {
        await reading;
        if (!read || stale || (await store.count()) !== reviews.length) {
          stale = false;
          readAll();
          await reading;
        }
      });
    return checking;
  }

  // A word saved again, renamed or removed: its reviews are read again, by
  // word, which is quick. A rename files them under its new ID, as many as
  // before, so counting them (refresh) doesn't tell. Before the screens are
  // told, this being the first to listen (main.js).
  data.onChange(async (notice) => {
    if (notice.kept || notice.everything) {
      return; // told of by add() and correct(), or left to refresh()
    }
    const ids = [...notice.changed, ...notice.gone];
    const found = (await Promise.all(ids.map((id) => store.ofWord(id)))).flat().map(heldOf);
    putInPlace(found);
    savedWhileReading?.push(...found);
    // Which of them were "I know this word" is told by the word's ID, for
    // the days before today.
    if (notice.gone.length > 0 && found.some((review) => review.markedKnown)) {
      readDays = null;
      daysBefore = null;
    }
  });

  return {
    refresh,

    // Some reviews held were changed elsewhere, as many as before (a sync
    // that brings a corrected grade): the next refresh() reads them again.
    outOfDate() {
      stale = true;
    },

    // Whether the reviews have been read at least once, and a promise for
    // the reading under way. They are read after the first card is up: it
    // doesn't need them, and reading them first left the writing area empty
    // for seconds on a tablet (2026-10-26). Until then the streak waits,
    // "What are tones?" is not offered, and leeches go by the cards alone.
    isRead: () => read,
    whenRead: () => reading,

    // A promise for every review, up to date, as { id, cardId, wordId, time,
    // markedKnown, grade, duration } and, for a writing review made in the
    // app, { type, script, passedPerChar }. Not to be changed; a new list
    // after every change.
    async list() {
      await refresh();
      return asList();
    },

    // Reviews just saved.
    add(saved) {
      const held = saved.map(heldOf);
      reviews.push(...held);
      savedWhileReading?.push(...held);
      version += 1;
    },

    // A review saved again with another grade (looking back in Review).
    correct(review) {
      const held = heldOf(review);
      putInPlace([held]);
      savedWhileReading?.push(held);
    },

    // The streak at `time` (streakAt in streak.js).
    streak(time) {
      const day = studyDayKey(time);
      const dayStart = startOfStudyDay(time);
      const days = studyByDay(
        reviews.filter((review) => review.time >= dayStart),
        data.words().filter((word) => word.learnedAt >= dayStart),
      );
      const { streakCards, streakWords } = getSettings();
      return streakAt(new Map([...studiedBefore(day, dayStart), ...days]), time, { cards: streakCards, words: streakWords });
    },

    // Whether a card is a leech now, a tamed one being none (isLeech).
    isLeech: cardIsLeech,

    // Whether a card is one once answered (isLeechAnswered). right: whether
    // the answer was right, or null if that is not known.
    isLeechOnceAnswered: (card, right, time) => isLeechAnswered(card, lapsesOfALeech(), lastMiss(card), right, time),

    // Whether a leech is among those worked on today, or would be if missed
    // now.
    leechFitsToday(card) {
      const limit = leechLimit();
      return limit === null || withinLeechBudget(card.id, leechesMissed(), limit);
    },

    // A function card → true if that card is a leech beyond today's budget:
    // it waits until the other cards are done (planSession). Made once for
    // each plan, so the leeches missed today are worked out once.
    beyondLeechBudget() {
      const limit = leechLimit();
      const missed = limit === null ? [] : leechesMissed();
      if (limit === null || missed.length < limit) {
        return () => false;
      }
      return (card) => countsTowardLeechBudget(card) && cardIsLeech(card) && !withinLeechBudget(card.id, missed, limit);
    },

    // What makes a writing leech just answered a leech (causeOfAnswer):
    // 'character', 'characters', 'word', 'mixed' or 'unclear'; null until the
    // reviews are first read.
    // passedPerChar: the answer's verdicts; pastMissed: the characters missed
    // in the card's earlier reviews (pastMissedChars), or null
    causeOf(card, word, passedPerChar, pastMissed) {
      if (!read || !card) {
        return null;
      }
      return causeOfAnswer(
        card,
        word,
        passedPerChar,
        pastMissed,
        resultsPerChar(),
        data.cardList(),
        (id) => data.word(id),
        cardIsLeech,
        new Set(getSettings().knownChars || []),
      );
    },

    // The IDs of the cards answered Again today, a Set.
    missedToday() {
      const dayStart = today();
      return new Set(
        reviews
          .filter((review) => review.time >= dayStart && review.grade === AGAIN && !review.markedKnown)
          .map((review) => review.cardId),
      );
    },

    // Whether the learner may still not know what a tone is: fewer than
    // three tone cards graded (the owner, 2026-10-21). A lesson's tone step
    // is practice and is not saved, and a word answered by "I know this word"
    // was not answered at all, so neither counts. False until the reviews
    // are read, only for a moment as the app starts.
    newToTones() {
      if (!read) {
        return false;
      }
      if (!pastToneHelp) {
        // Counting stops at the number needed: going through every review
        // took a tenth of a second on a tablet with a long history.
        let graded = 0;
        for (const review of reviews) {
          if (/#tone(#|$)/.test(review.cardId) && !review.markedKnown && ++graded >= TONE_HELP_UNTIL) {
            break;
          }
        }
        pastToneHelp = graded >= TONE_HELP_UNTIL;
      }
      return !pastToneHelp;
    },
  };
}
