// What Review and Learn show next, decided from plain numbers: a card, the
// screen that asks how many, or one of the ends. Plain calculation, tested in
// tests/nextScreen.test.js; review.js, practiceRound.js and formsLesson.js
// put the answer on screen (studyScreen.js).

// Review.
//   plan:     what planSession gave (session.js)
//   sitting:  { limit, done }: the number of cards chosen (null for all) and
//             those graded since; null before anything is chosen
//   askFirst: whether to ask how many when there are many (a setting)
//   smallestLimit: the smallest number offered; with no more cards than that
//             there is nothing to choose
//   words, studied: how many words there are, and in the decks studied
//
// Returns
//   'ask'          how many cards to review?
//   'card'         plan.next
//   'limitReached' the number chosen is done, with cards still to do
//   'noWords', 'deckEmpty'
//   'nothingYet'   every word still waits in Learn
//   'allDone'      the end of Review, after studying
export function nextInReview({ plan, sitting, askFirst, smallestLimit, words, studied }) {
  if (plan.next) {
    if (!sitting) {
      return askFirst && plan.dueCount + plan.newCardCount > smallestLimit ? 'ask' : 'card';
    }
    return sitting.limit !== null && sitting.done >= sitting.limit ? 'limitReached' : 'card';
  }
  if (words === 0) {
    return 'noWords';
  }
  if (studied === 0) {
    return 'deckEmpty';
  }
  return plan.waitingCount === studied ? 'nothingYet' : 'allDone';
}

// Learn: a sitting of `size` words, `learned` of them so far, with `waiting`
// words left to learn. words: how many words there are at all; inDeck: true
// when one deck is studied.
//
// Returns 'word', 'summary' (the sitting is done), 'noWords', 'noneInDeck',
// 'noneWaiting', or 'goalReached' (nothing for today, and no word learned
// here to list: a goal of 0, or one met by writing cards learned again in the
// other script).
export function nextInLearn({ size, learned, waiting, words, inDeck }) {
  if (sittingDone({ size, learned, waiting })) {
    return 'summary';
  }
  if (waiting === 0) {
    return words === 0 ? 'noWords' : inDeck ? 'noneInDeck' : 'noneWaiting';
  }
  return size === 0 ? 'goalReached' : 'word';
}

// Learning the forms in the other script, the same way: 'word', 'summary' or
// 'noneWaiting'.
export function nextInForms({ size, learned, waiting }) {
  if (sittingDone({ size, learned, waiting })) {
    return 'summary';
  }
  return waiting === 0 ? 'noneWaiting' : 'word';
}

const sittingDone = ({ size, learned, waiting }) => learned > 0 && (learned >= size || waiting === 0);

// Practice at the end of Review: 'card' or 'end'. count: the cards there are;
// limit: how many to do; done: how many went by.
export function nextInRound({ count, limit, done }) {
  return done < Math.min(count, limit) ? 'card' : 'end';
}
