// Practice at the end of Review: with all of today's cards done, "Practice
// again" goes through them once more, those missed today first; at the end of
// that, "Practice all my cards" goes through every card, the most likely to be
// forgotten first, asking how many first as Review does (tester 4,
// 2026-10-27: with few cards the day was over too soon; the owner chose this).
// It is practice: nothing is saved, the schedule, the Progress tab and the
// streak are untouched, and "Next card" takes the grades' place. Cards that
// come due meanwhile wait for Review, which comes back when practice ends or
// Review is left.
//
// Out of review.js since 2026-12-26 (docs/cards.md). It says which card is
// next and when practice ends; Review puts the card up.

import { practiceCards } from './session.js';
import { retrievability } from './scheduler.js';
import { nextInRound } from './nextScreen.js';
import { endHeading, endLine } from './studyScreen.js';
import { t } from './text.js';

// screen:   the study screen (studyScreen.js)
// settings: the current settings
// history:  the past reviews (reviewHistory.js)
// words():  the words of the decks studied
// cards():  card ID → card
// catalog:  which cards they can have, as Review plans them
// putUp(card, { number, count }): puts a card up for practice; a promise,
//           false if it can't be written (no stroke data)
// showAsk(what): shows "How many cards?" (what: as screen.ask)
// showEnd(what): shows an end with no card up (what: as screen.end)
// goOn():   Review works out what is next, asking this round first
export function createPracticeRound({ screen, settings, history, words, cards, catalog, putUp, showAsk, showEnd, goOn }) {
  // { which: 'today', 'all' or 'chars', cards: [{ word, type, card }] in
  //   order, done: how many went by, limit: how many to do (all of them, or
  //   the number chosen), step: the number chosen, for "Keep going" }, or null.
  let round = null;

  // The cards to practice; waits for the reviews to be read, only for a
  // moment as the app starts.
  async function cardsToPractice(which) {
    await history.whenRead();
    const now = Date.now();
    return practiceCards(words(), cards(), now, {
      which,
      missedToday: history.missedToday(),
      retrievability: (card) => retrievability(card.fsrsState, now),
      catalog,
    });
  }

  // Whether any card was reviewed today, which "Practice again" goes through.
  const reviewedToday = () => practiceCards(words(), cards(), Date.now(), { which: 'today', catalog }).length > 0;

  async function start(which, limit = null) {
    const chosen = await cardsToPractice(which);
    round = { which, cards: chosen, done: 0, limit: limit ?? chosen.length, step: limit };
    goOn();
  }

  // All cards, asking how many first when there are many, as Review does.
  async function startAll() {
    const total = (await cardsToPractice('all')).length;
    if (settings.reviewStart && total > screen.smallestLimit) {
      round = null;
      showAsk({
        total,
        heading: t('review.practiceStartCount', { count: total }),
        all: t('review.practiceAllOfThem'),
        choose: (limit) => start('all', limit),
      });
      return;
    }
    start('all');
  }

  function end() {
    const left = round.cards.length - round.done;
    showEnd({
      message: [endHeading(t('review.practiceDone')), endLine(t('review.practicedCount', { count: round.done }))],
      buttons: {
        // Today's cards done: on to all of them. A number of all of them
        // done, with more left: as many again.
        practiceAll: round.which === 'today',
        more: round.which === 'all' && left > 0 ? t('review.moreButton', { count: Math.min(round.step, left) }) : false,
        roundBack: true,
      },
    });
  }

  return {
    isOn: () => round !== null,
    // Whether it is of weak characters (startCharacters).
    ofCharacters: () => round?.which === 'chars',

    // "Practice again" goes through today's cards; with none reviewed today
    // it is "Practice my cards", and goes through all of them.
    start: () => (reviewedToday() ? start('today') : startAll()),
    startLabel: () => t(reviewedToday() ? 'review.practiceAgain' : 'review.practiceMyCards'),
    startAll,

    // Weak characters, from the Words tab (weakChars.js).
    startCharacters(characters) {
      round = { which: 'chars', cards: characters, done: 0, limit: characters.length, step: null };
    },

    // "Keep going": as many again.
    keepGoing() {
      round.limit += round.step;
      goOn();
    },

    // The next card, or the end of practice.
    async show() {
      if (nextInRound({ count: round.cards.length, limit: round.limit, done: round.done }) === 'end') {
        end();
        return;
      }
      const shownRound = round;
      const entry = round.cards[round.done];
      // The card as it is now (it may have been reviewed since practice
      // began). A weak character's has none (practiceCharacters).
      const card = entry.card ? (cards().get(entry.card.id) ?? entry.card) : null;
      const place = { number: round.done + 1, count: Math.min(round.limit, round.cards.length) };
      if ((await putUp({ ...entry, card }, place)) === false && round === shownRound) {
        round.done += 1;
        goOn();
      }
    },

    // The card up has gone by.
    cardDone() {
      round.done += 1;
      goOn();
    },

    // Words removed meanwhile: only the cards of those in `present` (IDs)
    // are still to come.
    keepOnly(present) {
      if (round) {
        const rest = round.cards.slice(round.done).filter((entry) => present.has(entry.word.id));
        round.cards = [...round.cards.slice(0, round.done), ...rest];
      }
    },

    stop() {
      round = null;
    },
  };
}
