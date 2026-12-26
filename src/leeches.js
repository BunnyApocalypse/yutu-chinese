// Leeches: cards that keep being forgotten. Plain calculation, no page or
// database.
//
// The scheduler counts, for each card, how often it was graded Again after
// it had been learned (a "lapse"; `lapses` in the card's FSRS state). A card
// with as many lapses as the "leech" setting says is a leech. Nothing is
// stored for this: the count is part of the card, and comes out the same
// when cards are worked out afresh from their reviews (merge.js).
//
// A leech is tamed (the owner, 2026-12-01) once it is answered right at
// least TAMED_AFTER_DAYS after it was last forgotten: it is then no longer a
// leech, until it is forgotten again. Measured on the owner's history before
// choosing (2026-12-01, `docs/cards.md`): a streak of right answers says
// little, since after a miss the reviews come a day or two apart, but a
// right answer after a week is as good a sign as one after a month or three.
// Like the lapses, the last miss is worked out from the reviews, so it is the
// same on every device and nothing is stored for it.
//
// What to do about a leech (a mnemonic, a better meaning, practice) is the
// learner's business, which is what the exports below are for.

import { cardIdFor, lastReviewOf, scriptOfCardId } from './session.js';
import { AGAIN } from './scheduler.js';
import { t, formatList } from './text.js';

export const DEFAULT_LEECH_LAPSES = 6;
export const MIN_LEECH_LAPSES = 2;
export const MAX_LEECH_LAPSES = 30;
export const TAMED_AFTER_DAYS = 7;
const TAMED_AFTER_MS = TAMED_AFTER_DAYS * 24 * 60 * 60 * 1000;

// How often a card has been forgotten.
export function lapsesOf(card) {
  return (card && card.fsrsState && card.fsrsState.lapses) || 0;
}

// True if a miss at `lastMissAt` and a right answer at `rightAt` are far
// enough apart to tame a leech.
const tamedBy = (lastMissAt, rightAt) => rightAt - lastMissAt >= TAMED_AFTER_MS;

// card:       the card record
// threshold:  how many lapses make a leech (the setting)
// lastMissAt: when the card was last forgotten (lastMissOf), or null when
//             that is not known: then a card with enough lapses counts as a
//             leech, as before taming existed
export function isLeech(card, threshold, lastMissAt = null) {
  if (lapsesOf(card) < threshold) {
    return false;
  }
  // Every review after the last miss was right, so the card's last review
  // is its latest right answer.
  return lastMissAt === null || !tamedBy(lastMissAt, lastReviewOf(card));
}

// The same, at the moment a card has just been answered and not yet graded.
// answeredRight: true or false as the answer was judged, or null if the app
//                doesn't judge this kind (the learner grades it); now: the
//                answer's time. Answered wrong, a leech is one again even if
//                it was tamed; answered right a week after the last miss, it
//                is tamed by this answer.
export function isLeechAnswered(card, threshold, lastMissAt, answeredRight, now) {
  if (lapsesOf(card) < threshold) {
    return false;
  }
  if (answeredRight === false || lastMissAt === null) {
    return true;
  }
  return !tamedBy(lastMissAt, answeredRight ? now : lastReviewOf(card));
}

// When each card was last forgotten: a Map from card ID to the time of its
// newest review graded Again. Reviews may be whole reviews or the few fields
// Review keeps of each ({ cardId, time, grade, markedKnown }).
export function lastMisses(reviews) {
  const last = new Map();
  for (const review of reviews) {
    if (review.grade === AGAIN && !review.markedKnown && review.time > (last.get(review.cardId) ?? -Infinity)) {
      last.set(review.cardId, review.time);
    }
  }
  return last;
}

// ---- The daily leech budget (the owner, 2026-12-10) ----
//
// Relearning a leech properly takes time: a miss, tracing it, and getting it
// right again later in the same sitting. On the owner's history a writing
// leech took about 23 seconds a review against 15 for other cards, and their
// sittings are about 22 minutes, so ten or so leeches a sitting is what fits;
// research on study time agrees that extra time on the hardest items pays
// off poorly. So only the first leeches missed each day are worked on (come
// back first in the sitting, traced); the rest wait until the other cards
// are done (planSession in session.js) and aren't traced (cardLeechHelp.js).
// Counted by leeches missed, not shown: one answered right needs no work.
export const DEFAULT_LEECHES_PER_DAY = 10;
export const MIN_LEECHES_PER_DAY = 3;
export const MAX_LEECHES_PER_DAY = 30;

// Whether a card is one the budget counts and holds back: writing cards only
// (the owner, 2026-12-15). The time above is a writing leech's, and tracing,
// which pays off only when the card comes back in the sitting, is for
// writing; a tone, meaning or pinyin leech takes seconds. Counting them too
// let them take writing leeches' places: on the owner's backup of
// 2026-12-12 tone leeches did on 17 of 43 days.
export function countsTowardLeechBudget(card) {
  return card?.type === 'writing';
}

// The leeches missed since `dayStart`, each once, in the order first missed
// that day: an array of card IDs.
// reviews:     whole reviews or the few fields Review keeps of each
// isLeechCard: card ID → true if that card is a leech now (one missed today
//              is a leech if it has enough lapses: its last miss is today)
export function leechesMissedToday(reviews, dayStart, isLeechCard) {
  const today = reviews
    .filter((review) => review.time >= dayStart && review.grade === AGAIN && !review.markedKnown)
    .sort((a, b) => a.time - b.time);
  const missed = [];
  for (const review of today) {
    if (!missed.includes(review.cardId) && isLeechCard(review.cardId)) {
      missed.push(review.cardId);
    }
  }
  return missed;
}

// Whether a leech is one worked on today: the budget is off (limit null),
// the card is among the first `limit` missed today, or fewer than `limit`
// have been missed so far (so a miss now would be one of them).
export function withinLeechBudget(cardId, missedToday, limit) {
  if (limit === null) {
    return true;
  }
  const place = missedToday.indexOf(cardId);
  return place === -1 ? missedToday.length < limit : place < limit;
}

// For a leech's tone card (review.js, toneFlow.js): whether a wrong tone
// repeats the one given when the card was last forgotten. In the owner's
// history 20 of the 27 tone cards missed twice in the app gave the same
// wrong answer (2026-12-01): a tone learned wrong more than forgotten.
//
// lastMiss: the review that last graded the card Again (with givenTones and
//           passedPerChar, as saved for a tone card), or null
// Returns a function (position, tone) → true if this wrong tone repeats it.
export function sameWrongTones(lastMiss) {
  const given = lastMiss?.givenTones;
  const passed = lastMiss?.passedPerChar;
  if (!Array.isArray(given) || !Array.isArray(passed)) {
    return () => false;
  }
  return (position, tone) => passed[position] === false && given[position] === tone;
}

// For a leech's writing card (cardLeechHelp.js): which of its
// characters were missed in its earlier reviews, so that only those are
// traced (the owner, 2026-12-01: in 於是, a leech for 於, a 是 slipping once
// for messy writing was traced too). Only reviews made in the app say which
// character was missed; reviews brought over from Skritter or Anki don't.
//
// card:    the writing card
// reviews: the word's reviews (any card), before the answer just given
// length:  how many characters are written on the card
// Returns a Set of positions, or null if no review of the card says which
// characters were missed (then every character missed now is traced).
export function pastMissedChars(card, reviews, length) {
  let known = false;
  const missed = new Set();
  for (const review of reviews) {
    const passed = review.passedPerChar;
    // A review of the word when it was written differently says nothing
    // about these characters.
    if (review.cardId !== card.id || review.markedKnown || !Array.isArray(passed) || passed.length !== length) {
      continue;
    }
    known = true;
    passed.forEach((each, position) => {
      if (each === false) {
        missed.add(position);
      }
    });
  }
  return known ? missed : null;
}

// The help for a writing leech just missed (cardLeechHelp.js):
//   link:  whether to show the word's link, the meanings of all its
//          characters at once: when it is not one character's alone (the
//          owner, 2026-12-04)
//   trace: the positions of the characters to trace: those missed now, and
//          missed before where the card's reviews say. None in a leech of
//          the word, since its characters are written well elsewhere.
//
// cause:         what makes it a leech (causeOfAnswer), or null
// passedPerChar: the answer's verdicts
// pastMissed:    pastMissedChars (a Set of positions), or null
export function helpForLeech(cause, passedPerChar, pastMissed) {
  const missed = passedPerChar.flatMap((passed, position) =>
    passed === false && (pastMissed === null || pastMissed.has(position)) ? [position] : [],
  );
  return {
    link: cause !== null && cause !== 'character',
    trace: cause === 'word' ? [] : missed,
  };
}

// How many of `cards` were tamed at or after `since` and are tamed still:
// leeches whose first right answer a week or more after their last miss was
// then. For the line above the Words tab's leeches (wordsPanel.js).
//
// reviews: whole review records, or the few fields lastMisses takes
export function tamedSince(cards, reviews, threshold, since) {
  const misses = lastMisses(reviews);
  // Each card's first right answer far enough after its last miss.
  const tamedAt = new Map();
  for (const review of reviews) {
    const miss = misses.get(review.cardId);
    if (review.grade === AGAIN || review.markedKnown || miss === undefined || !tamedBy(miss, review.time)) {
      continue;
    }
    if (review.time < (tamedAt.get(review.cardId) ?? Infinity)) {
      tamedAt.set(review.cardId, review.time);
    }
  }
  return cards.filter(
    (card) => lapsesOf(card) >= threshold && lastMissOf(card, misses) !== null && (tamedAt.get(card.id) ?? -Infinity) >= since,
  ).length;
}

// When a card was last forgotten, from lastMisses; null if it never was
// since it began (a card started over begins afresh: its misses before that
// don't count).
export function lastMissOf(card, misses) {
  const time = misses.get(card.id);
  return time !== undefined && time >= (card.firstReviewedAt ?? -Infinity) ? time : null;
}

// ---- What makes a writing leech: a character, or the word ----
//
// A word's writing card can keep being forgotten for three reasons (the
// owner, 2026-12-04): one of its characters is hard, each of them is, or
// the word itself is: its characters are written well in other words, but
// which ones make up this word doesn't come back. The card alone can't tell
// these apart; the learner's other words can, since the reviews made in the
// app say which character of a word was missed (passedPerChar). Measured on
// the owner's backup of 2026-12-04 (414 writing leeches): 49 one character,
// 24 both, 44 the word, 44 one of each, 66 words of one character, the
// rest not yet known (docs/cards.md).
//
// The causes:
//   'character':  one character missed, and it slips in other words too
//   'characters': two or more missed, each slipping in other words too
//   'word':       the characters missed are written well in other words
//   'mixed':      some missed slip elsewhere, others are written well there
//   'unclear':    not known (a character in no other word, or too few
//                 reviews to say)
// Like the leech itself, the cause is worked out from reviews and cards,
// so nothing is stored and every device agrees.

// How many reviews of a character, or of a card, say enough to judge it.
const ENOUGH_REVIEWS = 3;
// A character missed in this share of its reviews in other words or more
// slips there too.
const WEAK_SHARE = 0.25;
// A card forgotten this often or less, with enough reviews, is known well.
const WELL_KNOWN_LAPSES = 2;

// A character in a script, as a key: stroke data and forms differ by script.
const charKey = (script, char) => `${script}|${char}`;

// The characters of a word as written in a script, without spaces.
export const charsOf = (word, script) => Array.from(word?.[script] || '').filter((char) => char.trim() !== '');

// Each character's results in the writing reviews made in the app (the
// only ones that say which character was missed), card by card: a Map from
// charKey to a Map from card ID to { missed, of }.
//
// reviews: whole review records, or the few fields Review keeps (with
//          passedPerChar for a writing review); others are passed over
// wordOf:  gives the word of an ID (or undefined)
export function charResults(reviews, wordOf) {
  const results = new Map();
  for (const review of reviews) {
    const passed = review.passedPerChar;
    if (!Array.isArray(passed) || review.markedKnown || !review.cardId?.includes('#writing')) {
      continue;
    }
    const script = scriptOfCardId(review.cardId);
    const chars = charsOf(wordOf(review.wordId), script);
    // A review of the word when it was written differently says nothing.
    if (chars.length !== passed.length) {
      continue;
    }
    chars.forEach((char, position) => {
      const key = charKey(script, char);
      if (!results.has(key)) {
        results.set(key, new Map());
      }
      const byCard = results.get(key);
      const result = byCard.get(review.cardId) || { missed: 0, of: 0 };
      result.of += 1;
      result.missed += passed[position] === false ? 1 : 0;
      byCard.set(review.cardId, result);
    });
  }
  return results;
}

// How a character does in the learner's other words: 'weak', 'fine',
// 'alone' (in no other word studied) or 'unknown'.
//
// char, script: the character and the script it is written in
// cardId:       the leech's card, left out
// results:      charResults
// others:       the other writing cards with this character in this script,
//               as [{ card, leech, single }]: leech true if that card is a
//               leech now, single true for the character's own card (a
//               word of one character)
//
// It slips there if its own card is a leech, if another leech missed it in
// the app, or if it was missed in a quarter or more of its reviews in other
// words. It is written well if it was missed less often than that, or if a
// word with it is known well: no leech, 3 reviews or more, forgotten twice
// at most (Skritter's whole-word reviews say that much: the word can't be
// written without the character). A character the learner said they know (the setting knownChars,
// `known`, a Set) is written well, whatever its reviews say (the owner,
// 2026-12-08).
export function howCharDoes(char, script, cardId, results, others, known = null) {
  if (known?.has(char)) {
    return 'fine';
  }
  const leeches = new Set(others.filter(({ leech }) => leech).map(({ card }) => card.id));
  let missed = 0;
  let of = 0;
  let missedByLeech = false;
  for (const [otherId, result] of results.get(charKey(script, char)) || []) {
    if (otherId === cardId) {
      continue;
    }
    missed += result.missed;
    of += result.of;
    missedByLeech ||= leeches.has(otherId) && result.missed > 0;
  }
  if (others.some(({ single, leech }) => single && leech) || missedByLeech || (of >= ENOUGH_REVIEWS && missed / of >= WEAK_SHARE)) {
    return 'weak';
  }
  const knownWell = ({ card, leech }) =>
    !leech && (card.fsrsState?.reps || 0) >= ENOUGH_REVIEWS && lapsesOf(card) <= WELL_KNOWN_LAPSES;
  if (of >= ENOUGH_REVIEWS || others.some(knownWell)) {
    return 'fine';
  }
  return others.length === 0 ? 'alone' : 'unknown';
}

// The cause of a writing leech of several characters (above).
//
// missedHere: for each character, true if it was ever missed on this card
//             (its reviews, and the answer just given); null if none of
//             the card's reviews says (Skritter's and Anki's don't): then
//             every character is judged
// elsewhere:  for each character, howCharDoes
export function leechCause(missedHere, elsewhere) {
  const judged = elsewhere.filter((_, position) => (missedHere ? missedHere[position] : true));
  const weak = judged.filter((how) => how === 'weak').length;
  if (judged.length > 0 && judged.every((how) => how === 'fine')) {
    return 'word';
  }
  if (judged.length > 0 && weak === judged.length) {
    return weak > 1 ? 'characters' : 'character';
  }
  if (!missedHere) {
    // Not known which character this card misses: one known to slip
    // elsewhere is the likeliest.
    return weak > 0 ? 'character' : 'unclear';
  }
  if (judged.some((how) => how === 'alone' || how === 'unknown')) {
    return 'unclear';
  }
  return judged.length > 0 ? 'mixed' : 'unclear';
}

// For each character of a card, true if any review of it says it was
// missed; null if none says (as pastMissedChars, by position).
function missedOnCard(card, reviews, length) {
  const missed = pastMissedChars(card, reviews, length);
  return missed ? Array.from({ length }, (_, position) => missed.has(position)) : null;
}

// The other writing cards with each character, for howCharDoes: a Map from
// charKey to [{ card, leech, single }], for the characters in `wanted` (a
// Set of charKeys), or all if null.
//
// isLeechCard: gives true for a card that is a leech now
export function cardsWithChars(cards, wordOf, isLeechCard, wanted = null) {
  const found = new Map();
  for (const card of cards) {
    if (card.type !== 'writing') {
      continue;
    }
    const script = scriptOfCardId(card.id);
    const chars = charsOf(wordOf(card.wordId), script);
    for (const char of new Set(chars)) {
      const key = charKey(script, char);
      if (wanted && !wanted.has(key)) {
        continue;
      }
      if (!found.has(key)) {
        found.set(key, []);
      }
      found.get(key).push({ card, leech: isLeechCard(card), single: chars.length === 1 });
    }
  }
  return found;
}

// The cause of one writing leech, from everything at hand.
//
// chars:      the card's characters (charsOf)
// missedHere: as leechCause
// results:    charResults; withChars: cardsWithChars
// known:      the characters the learner said they know (a Set), or null
export function causeOf(card, chars, missedHere, results, withChars, known = null) {
  if (chars.length < 2) {
    return 'character';
  }
  const script = scriptOfCardId(card.id);
  const elsewhere = chars.map((char) =>
    howCharDoes(
      char,
      script,
      card.id,
      results,
      (withChars.get(charKey(script, char)) || []).filter((other) => other.card.id !== card.id),
      known,
    ),
  );
  return leechCause(missedHere, elsewhere);
}

// The cause of a writing leech just answered (cardLeechHelp.js): as causeOf, with
// the characters missed on the card being those missed now or in its
// earlier reviews. Null where the answer's verdicts are not one per
// character of the card (a sentence asks only for its gap).
//
// passedPerChar: this answer's verdicts
// pastMissed:    pastMissedChars (a Set of positions), or null
// results:       charResults of the reviews held
// cards:         every card; wordOf: gives the word of an ID
// isLeechCard:   gives true for a card that is a leech now
// known:         as causeOf
export function causeOfAnswer(card, word, passedPerChar, pastMissed, results, cards, wordOf, isLeechCard, known = null) {
  const script = scriptOfCardId(card.id);
  const chars = charsOf(word, script);
  if (chars.length !== passedPerChar.length) {
    return null;
  }
  const wanted = new Set(chars.map((char) => charKey(script, char)));
  const withChars = cardsWithChars(cards, wordOf, isLeechCard, wanted);
  const missedHere = chars.map((_, position) => passedPerChar[position] === false || Boolean(pastMissed?.has(position)));
  return causeOf(card, chars, missedHere, results, withChars, known);
}

// Each character's results (charResults), worked out once for each list of
// reviews and of words.
const resultsKept = new WeakMap();
function charResultsKept(reviews, words) {
  const kept = resultsKept.get(reviews);
  if (kept?.words === words) {
    return kept.results;
  }
  const wordOf = new Map(words.map((word) => [word.id, word]));
  const results = charResults(reviews, (id) => wordOf.get(id));
  resultsKept.set(reviews, { words, results });
  return results;
}

// The cause of each writing leech in a list (findLeeches): a Map from card
// ID to the cause.
//
// words:       every word
// isLeechCard: gives true for any card that is a leech now; by default,
//              the cards of `leeches`
// known:       as causeOf
export function causesOfLeeches(leeches, words, cards, reviews, isLeechCard = null, known = null) {
  const wordOf = new Map(words.map((word) => [word.id, word]));
  const getWord = (id) => wordOf.get(id);
  const leechIds = new Set(leeches.map(({ card }) => card.id));
  const results = charResultsKept(reviews, words);
  const writingLeeches = leeches.filter(({ card }) => card.type === 'writing');
  const wanted = new Set(
    writingLeeches.flatMap(({ word, script }) => charsOf(word, script).map((char) => charKey(script, char))),
  );
  const withChars = cardsWithChars(cards, getWord, isLeechCard || ((card) => leechIds.has(card.id)), wanted);
  const { byCard } = groupedReviews(reviews);
  const causes = new Map();
  for (const { card, word, script } of writingLeeches) {
    const chars = charsOf(word, script);
    causes.set(card.id, causeOf(card, chars, missedOnCard(card, byCard.get(card.id) || [], chars.length), results, withChars, known));
  }
  return causes;
}

// ---- Suspended cards ----
//
// A word's `suspended` field lists the kinds of card ('meaning', 'writing')
// that are not to come up in Review. It is on the word, not on the card,
// because cards are worked out afresh from their reviews when two devices'
// data are combined, and a mark on the card would be lost. A word's writing
// cards in the two scripts are suspended together.

export function isSuspended(word, type) {
  return (word.suspended || []).includes(type);
}

// The word with one kind of card suspended.
export function withSuspended(word, type) {
  return isSuspended(word, type) ? word : { ...word, suspended: [...(word.suspended || []), type] };
}

// True if a review has just made a leech of a card: it was forgotten once
// more, and that brought it to the number of the setting or, for a card
// already past it (the number was lowered, or the card was switched back
// on), to any number above. This is when the "suspend" setting acts, so a
// card switched back on gets a chance until it is next forgotten.
export function becameLeech(cardBefore, cardAfter, threshold) {
  return lapsesOf(cardAfter) > lapsesOf(cardBefore) && isLeech(cardAfter, threshold);
}

// For a writing card: the character of the word that was missed most often,
// from the verdicts its reviews recorded.
//
// Returns { char, missed, of } (missed in `missed` of `of` reviews), or null
// if no character was ever missed or the reviews do not say.
function mostMissedCharacter(word, card, reviews) {
  const script = scriptOfCardId(card.id);
  const chars = Array.from(word[script]);
  const missed = chars.map(() => 0);
  let counted = 0;
  for (const review of reviews) {
    const sameCard =
      review.wordId === word.id &&
      review.type === card.type &&
      cardIdFor(word, review.type, review.script === 'simplified' ? 'simplified' : 'traditional') === card.id;
    // A review of the word when it was written differently says nothing
    // about these characters.
    if (!sameCard || !Array.isArray(review.passedPerChar) || review.passedPerChar.length !== chars.length) {
      continue;
    }
    counted += 1;
    review.passedPerChar.forEach((passed, index) => {
      missed[index] += passed ? 0 : 1;
    });
  }
  const most = Math.max(0, ...missed);
  return most > 0 ? { char: chars[missed.indexOf(most)], missed: most, of: counted } : null;
}

// The reviews grouped by word and by card, worked out once for each list of
// reviews (the Words tab keeps the same list until it reads them again).
// Each leech once looked through every review: 4 seconds for the owner's
// 191,000 on a computer (2026-12-04).
const grouped = new WeakMap();
function groupedReviews(reviews) {
  if (!grouped.has(reviews)) {
    const byWord = new Map();
    const byCard = new Map();
    for (const review of reviews) {
      if (!byWord.has(review.wordId)) {
        byWord.set(review.wordId, []);
      }
      if (!byCard.has(review.cardId)) {
        byCard.set(review.cardId, []);
      }
      byWord.get(review.wordId).push(review);
      byCard.get(review.cardId).push(review);
    }
    grouped.set(reviews, { byWord, byCard });
  }
  return grouped.get(reviews);
}

// The leeches among `cards`.
//
// words:     word records
// cards:     card records
// reviews:   review records: they say which leeches are tamed (left out
//            here) and which character of a writing card is missed; an
//            empty list leaves both out
// threshold: how many lapses make a leech
// allWords:  every word, when `words` are only some (a search): the cause
//            of a writing leech looks at the learner's other words
// known:     the characters the learner said they know (the setting
//            knownChars), as causeOf
//
// Returns [{ word, card, lapses, script, missedChar, cause }], most
// forgotten first:
//   script:     for a writing card, the script it is written in; else null
//   missedChar: for a writing card of several characters, see
//               mostMissedCharacter; else null
//   cause:      for a writing card, see leechCause ('character' for a word
//               of one character); else null
export function findLeeches(words, cards, reviews, threshold, allWords = words, known = null) {
  const wordOf = new Map(words.map((word) => [word.id, word]));
  const misses = lastMisses(reviews);
  const isLeechCard = (card) => isLeech(card, threshold, lastMissOf(card, misses));
  const { byWord } = groupedReviews(reviews);
  const leeches = cards
    .filter((card) => isLeechCard(card) && wordOf.has(card.wordId))
    .map((card) => {
      const word = wordOf.get(card.wordId);
      const writing = card.type === 'writing';
      return {
        word,
        card,
        lapses: lapsesOf(card),
        script: writing ? scriptOfCardId(card.id) : null,
        missedChar:
          writing && Array.from(word[scriptOfCardId(card.id)]).length > 1
            ? mostMissedCharacter(word, card, byWord.get(word.id) || [])
            : null,
        cause: null,
      };
    })
    .sort((a, b) => b.lapses - a.lapses || a.word.order - b.word.order);
  if (reviews.length > 0) {
    const causes = causesOfLeeches(leeches, allWords, cards, reviews, isLeechCard, known);
    for (const leech of leeches) {
      leech.cause = causes.get(leech.card.id) ?? null;
    }
  }
  return leeches;
}

// What a card asks, in a few words.
const KIND_KEYS = {
  meaning: 'leech.kindMeaning',
  pinyin: 'leech.kindPinyin',
  tone: 'leech.kindTone',
  writing: 'leech.kindWriting',
};
const kind = (type) => t(KIND_KEYS[type]);

// Why a writing leech keeps being forgotten, in a few words ("the word, not
// its characters"); '' where that is not known.
const CAUSE_KEYS = {
  character: 'leech.cause.character',
  characters: 'leech.cause.characters',
  word: 'leech.cause.word',
  mixed: 'leech.cause.mixed',
};
const causeText = (cause) => (CAUSE_KEYS[cause] ? t(CAUSE_KEYS[cause]) : '');

// The same, in the request to an AI model.
const PROMPT_CAUSE_KEYS = {
  character: 'leech.promptCause.character',
  characters: 'leech.promptCause.characters',
  word: 'leech.promptCause.word',
  mixed: 'leech.promptCause.mixed',
};

// "writing · forgotten 7 times · 習 missed 5 of 9 times · one character ·
// suspended"; the cause only for a word of several characters (one of one
// character is its character).
export function describeLeech(leech) {
  const { missedChar } = leech;
  const cause = leech.word && charsOf(leech.word, leech.script).length > 1 ? causeText(leech.cause) : '';
  return (
    t('leech.forgotten', { kind: kind(leech.card.type), count: leech.lapses }) +
    (missedChar ? ` · ${t('leech.missedChar', { char: missedChar.char, missed: missedChar.missed, count: missedChar.of })}` : '') +
    (cause ? ` · ${cause}` : '') +
    (isSuspended(leech.word, leech.card.type) ? ` · ${t('leech.suspended')}` : '')
  );
}

// "suspended: meaning, writing", for a word with suspended cards; else ''.
export function describeSuspended(word) {
  const kinds = (word.suspended || []).map(kind);
  return kinds.length > 0 ? t('leech.suspendedKinds', { kinds: formatList(kinds) }) : '';
}

// The characters a leech is about: the script of a writing card, otherwise
// the script the word is shown in.
//
// scriptOf: gives the script a word is shown in (scriptFor in words.js)
const charactersOf = (leech, scriptOf) => leech.word[leech.script || scriptOf(leech.word)];

// The learner's own ways to remember a leech (ownTips.js), "條件: … · 條: …":
// the word's, then that of the character missed most (of a word of one
// character, its own); '' if none.
//
// ownTips: Map character → the learner's tip (loadOwnTips), or null
function ownTipsOf(leech, scriptOf, ownTips) {
  const name = charactersOf(leech, scriptOf);
  const char = leech.missedChar?.char || (Array.from(name).length === 1 ? name : null);
  const parts = [];
  if (leech.word.ownTip) {
    parts.push(`${name}: ${leech.word.ownTip}`);
  }
  if (char && ownTips?.get(char)) {
    parts.push(`${char}: ${ownTips.get(char)}`);
  }
  return parts.join(' · ');
}

// The leeches as a list for a spreadsheet: one line each with tabs between
// the columns, under a line of captions.
//
// formatPinyin: turns stored pinyin into tone marks (wordList.js)
// ownTips: as for ownTipsOf; the last column
export function leechList(leeches, scriptOf, formatPinyin, ownTips = null) {
  const lines = leeches.map((leech) =>
    [
      charactersOf(leech, scriptOf),
      formatPinyin(leech.word.pinyin),
      // A tab or line break inside a meaning would break the columns.
      leech.word.definition.replace(/\s+/g, ' '),
      kind(leech.card.type),
      leech.lapses,
      leech.missedChar ? leech.missedChar.char : '',
      charsOf(leech.word, leech.script || scriptOf(leech.word)).length > 1 ? causeText(leech.cause) : '',
      // Kept to one line when saved (cleanTip), but a tab would still break
      // the columns.
      ownTipsOf(leech, scriptOf, ownTips).replace(/\s+/g, ' '),
    ].join('\t'),
  );
  return [t('leech.listCaptions'), ...lines].join('\n') + '\n';
}

// The leeches as a request to put to an AI model, for mnemonics. The app
// sends nothing anywhere: the text is for the learner to paste where they
// like.
// ownTips: as for ownTipsOf; what the learner uses to remember a word now
// is said after it, for the model to build on.
export function leechPrompt(leeches, scriptOf, formatPinyin, ownTips = null) {
  // One line per word, with everything forgotten about it.
  const byWord = new Map();
  for (const leech of leeches) {
    const key = `${leech.word.id} ${charactersOf(leech, scriptOf)}`;
    byWord.set(key, [...(byWord.get(key) || []), leech]);
  }
  const lines = [...byWord.values()].map((group) => {
    const [{ word }] = group;
    const trouble = group
      .map((leech) => {
        const trouble = leech.missedChar
          ? t('leech.promptTroubleChar', { kind: kind(leech.card.type), count: leech.lapses, char: leech.missedChar.char })
          : t('leech.promptTrouble', { kind: kind(leech.card.type), count: leech.lapses });
        // Why, for a writing card of several characters, where known.
        const several = leech.card.type === 'writing' && charsOf(leech.word, leech.script).length > 1;
        return several && PROMPT_CAUSE_KEYS[leech.cause]
          ? t('leech.promptWithCause', { trouble, cause: t(PROMPT_CAUSE_KEYS[leech.cause]) })
          : trouble;
      })
      .join('; ');
    const line = t('leech.promptWord', {
      word: charactersOf(group[0], scriptOf),
      pinyin: formatPinyin(word.pinyin),
      meaning: word.definition.replace(/\s+/g, ' '),
      trouble,
    });
    const own = [...new Set(group.flatMap((leech) => ownTipsOf(leech, scriptOf, ownTips).split(' · ')).filter(Boolean))];
    // (Without a full stop of its own: the text gives one.)
    return own.length > 0 ? `${line} ${t('leech.promptOwn', { own: own.join(' · ').replace(/[.。!！]$/, '') })}` : line;
  });
  return [t('leech.promptStart'), '', ...lines, '', t('leech.promptAsk')].join('\n') + '\n';
}
