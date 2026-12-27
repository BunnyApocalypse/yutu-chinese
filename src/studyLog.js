// The study log: every way an answer is recorded, in one place.
//
// Review and Learn (review.js) decide what to show; this module decides what
// is saved when the learner answers: the card as the answer leaves it and
// the review that says so (an answer graded, or corrected when looking back),
// a word marked as known or as learned, its other-script forms learned, a
// card suspended as a leech or started over. Each call builds the records,
// saves them, and hands back what was saved, for review.js to put in the
// copy it holds in memory. "Every review is logged" (CLAUDE.md) is kept here.
//
// It knows nothing of the page and nothing of IndexedDB: it saves through
// `store`, a small object of four functions. In the app that is db.js's
// (studyStore in review.js); in the tests, one that keeps the records in
// memory (tests/studyLog.test.js). The same idea as `local` in sync.js.
//
//   store.saveReview(card, review, onStored)
//                                    saves a card and its review together, or
//                                    what `onStored` makes of the card as
//                                    stored now; returns { card, review }
//   store.saveKnown(entries)         saves [{ word, cards, reviews }] together;
//                                    returns the words as saved
//   store.saveWord(word)             saves a word; returns it as saved
//   store.startCardsOver(word, ids)  removes the cards and saves the word;
//                                    returns the word as saved
//
// A word "as saved" carries the `changedAt` the database put on it (putAll in
// db.js), so the copy in memory is the same as the stored one.

import { CARD_TYPES, cardIdFor, otherScriptCardId, cardIdsOfKind } from './session.js';
import { gradeOptions, AGAIN } from './scheduler.js';
import { becameLeech, withSuspended } from './leeches.js';
import { markedKnown, withStartedOver } from './cardManager.js';
import { withoutBookkeeping } from './wordRecord.js';

// A writing card's verdicts, one per character. A word of one character has
// no verdict of its own to overrule (its row of slots is not shown): the
// grade is the verdict, Again for missed and the others for passed. Used
// when an answer is first graded and when it is corrected.
export function verdictsFor(type, grade, passedPerChar) {
  if (type === 'writing' && passedPerChar?.length === 1) {
    return [grade !== AGAIN];
  }
  return passedPerChar;
}

// store:       see above
// catalog:     the card catalog (cardCatalog.js): which kinds of card a word
//              has, its script, its cards in the other script
// getSettings: the settings now (leechAction, leechLapses)
// newId:       gives a new review ID (randomId in db.js)
// now:         the time, as Date.now() gives it (a test can fix it)
export function createStudyLog({ store, catalog, getSettings, newId, now = () => Date.now() }) {
  // An answer graded in Review or Learn.
  //
  // answer: {
  //   word, type,
  //   card:     the card before the answer, or null for its first
  //   other:    true for a card in the other script ("Also read")
  //   script:   that card's script (only with `other`)
  //   grade:    the grade given (scheduler.js)
  //   outcome:  the schedule for that grade, as offered on the buttons
  //             (gradeOptions(...)[grade]; it has a little chance in it, so
  //             it is taken as shown, not worked out again)
  //   suggestedGrade, time (when the card was finished, in ms),
  //   duration: how long it took in ms, or null (timing.js)
  //   details:  what was answered; the fields depend on the kind of card
  // }
  //
  // Returns { card, review, suspended }: the card and review saved, and the
  // word suspended as a leech (the setting leechAction), else null.
  async function record({ word, type, card, other = false, script, grade, outcome, suggestedGrade, time, duration, details }) {
    const cardScript = other ? script : catalog.scriptOf(word);
    // Writing cards are kept per script (see cardIdFor); a card in the
    // other script has an ID of its own (otherScriptCardId).
    const id = other ? otherScriptCardId(word, type, cardScript) : cardIdFor(word, type, cardScript);
    const answered = details?.passedPerChar
      ? { ...details, passedPerChar: verdictsFor(type, grade, details.passedPerChar) }
      : details;
    const newCard = {
      id,
      wordId: word.id,
      type,
      due: outcome.due,
      firstReviewedAt: card ? card.firstReviewedAt : time,
      lastReviewedAt: time,
      fsrsState: outcome.fsrsState,
    };
    const review = {
      id: newId(),
      cardId: id,
      wordId: word.id,
      type,
      time,
      grade,
      suggestedGrade,
      script: cardScript,
      log: outcome.log,
      ...answered,
      ...(duration !== null && duration !== undefined && { duration }),
    };
    // The app open in two tabs: each has its own copy of the cards, and the
    // card may have been graded in the other one since this copy was read.
    // Then the answer goes on from the card as stored, or the schedule the
    // other answer gave would be lost (a card missed there came back in 278
    // days, not 3; 2026-12-27). If the other answer is the later one, its
    // card stands, and this review is only logged.
    const goOnFromStored = (stored) => {
      if (!stored || stored.lastReviewedAt <= (card?.lastReviewedAt ?? 0)) {
        return null;
      }
      if (stored.lastReviewedAt > time) {
        return { card: stored, review };
      }
      const { due, fsrsState, log } = gradeOptions(stored.fsrsState, new Date(time))[grade];
      return {
        card: { ...newCard, due, fsrsState, firstReviewedAt: stored.firstReviewedAt },
        review: { ...review, log },
      };
    };
    const saved = await store.saveReview(newCard, review, goOnFromStored);
    // Forgotten once too often: with that setting, the card is suspended.
    const settings = getSettings();
    const suspended =
      settings.leechAction === 'suspend' && becameLeech(card, saved.card, settings.leechLapses)
        ? await suspend(word, type)
        : null;
    return { ...saved, suspended };
  }

  // An answer corrected when looking back at it (review.js, "Looking back"):
  // the review is saved again under its own ID and time with grade `grade`
  // (and these verdicts on a writing or tone card, and `extra` fields), and
  // the card as that grade would have left the card before it. It is the one
  // change ever made to a saved review (the owner: "this is a correction,
  // not an addition").
  //
  // entry: { type, cardBefore, card, review }, as review.js remembers it.
  // Returns { card, review } as saved.
  async function correct(entry, grade, passedPerChar, extra = {}) {
    const time = entry.review.time;
    const outcome = gradeOptions(entry.cardBefore ? entry.cardBefore.fsrsState : null, new Date(time))[grade];
    const verdicts = verdictsFor(entry.type, grade, passedPerChar);
    const card = { ...entry.card, due: outcome.due, fsrsState: outcome.fsrsState };
    // `correctedAt` tells this copy from the first, which syncing may already
    // have sent to another device (merge.js).
    const review = {
      ...entry.review,
      grade,
      log: outcome.log,
      ...(verdicts && { passedPerChar: verdicts }),
      ...extra,
      correctedAt: now(),
    };
    await store.saveReview(card, review);
    return { card, review };
  }

  // "I know this word": what marking it as known saves (markedKnown in
  // cardManager.js), its cards of the kinds it has, in its script. Not saved
  // yet: in Learn it waits for Undo first (review.js, commitKnown).
  // cards: all card records. Returns { word, cards, reviews }.
  function known(word, cards) {
    return markedKnown(
      word,
      cards,
      CARD_TYPES.filter((type) => catalog.hasCardType(word, type)),
      catalog.scriptOf(word),
      now(),
      newId,
    );
  }

  // Saves a word marked as known (from known()). Returns it as saved:
  // { word, cards, reviews }.
  async function saveKnown(entry) {
    const [word] = await store.saveKnown([entry]);
    return { ...entry, word };
  }

  // A word's lesson finished in Learn: it is learned now, with how long the
  // lesson took in ms (or null; timing.js). Returns the word as saved.
  function learned(word, duration) {
    return store.saveWord({
      ...word,
      learnedAt: now(),
      ...(duration !== null && duration !== undefined && { learnDuration: duration }),
    });
  }

  // A word's forms in the other script gone through (otherScript.js):
  // `canRead` if the learner said "I can read this", whose cards in the
  // other script then count as known (as known() does for a word), else it
  // only notes they were learned. cards: all card records.
  // Returns { word, cards, reviews } as saved.
  async function formsLearned(word, cards, canRead) {
    const time = now();
    if (!canRead) {
      return { word: await store.saveWord({ ...word, formsLearnedAt: time }), cards: [], reviews: [] };
    }
    const other = catalog.otherCardsOf({ ...word, formsLearnedAt: time });
    const entry = markedKnown(word, cards, other?.types ?? [], other?.script, time, newId, {
      idOf: otherScriptCardId,
      mark: 'formsLearnedAt',
    });
    return saveKnown(entry);
  }

  // One kind of card of a word suspended (leeches.js, withSuspended).
  // Returns the word as saved.
  function suspend(word, type) {
    // `changedAt` is put on again when the word is saved.
    return store.saveWord(withoutBookkeeping(withSuspended(word, type)));
  }

  // One kind of card of a word started over: its cards are removed and the
  // word notes when (withStartedOver), in both scripts for a writing card,
  // as the word's page does (cardsPanel.js). Its reviews stay.
  // Returns { word, cardIds }: the word as saved and the cards removed.
  async function startOver(word, type) {
    const startedOver = withoutBookkeeping(withStartedOver(word, type, now()));
    const cardIds = cardIdsOfKind(word, type);
    return { word: await store.startCardsOver(startedOver, cardIds), cardIds };
  }

  return { record, correct, known, saveKnown, learned, formsLearned, suspend, startOver };
}
