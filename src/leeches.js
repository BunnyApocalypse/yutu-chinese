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

import { cardIdFor, lastReviewOf } from './session.js';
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

// For a leech's writing card (review.js, traceIfLeech): which of its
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

// The script a card is written in, going by its ID (see cardIdFor).
const scriptOfCard = (card) => (card.id.endsWith('#simplified') ? 'simplified' : 'traditional');

// For a writing card: the character of the word that was missed most often,
// from the verdicts its reviews recorded.
//
// Returns { char, missed, of } (missed in `missed` of `of` reviews), or null
// if no character was ever missed or the reviews do not say.
function mostMissedCharacter(word, card, reviews) {
  const script = scriptOfCard(card);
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

// The leeches among `cards`.
//
// words:     word records
// cards:     card records
// reviews:   review records: they say which leeches are tamed (left out
//            here) and which character of a writing card is missed; an
//            empty list leaves both out
// threshold: how many lapses make a leech
//
// Returns [{ word, card, lapses, script, missedChar }], most forgotten first:
//   script:     for a writing card, the script it is written in; else null
//   missedChar: for a writing card of several characters, see
//               mostMissedCharacter; else null
export function findLeeches(words, cards, reviews, threshold) {
  const wordOf = new Map(words.map((word) => [word.id, word]));
  const misses = lastMisses(reviews);
  return cards
    .filter((card) => isLeech(card, threshold, lastMissOf(card, misses)) && wordOf.has(card.wordId))
    .map((card) => {
      const word = wordOf.get(card.wordId);
      const writing = card.type === 'writing';
      return {
        word,
        card,
        lapses: lapsesOf(card),
        script: writing ? scriptOfCard(card) : null,
        missedChar:
          writing && Array.from(word[scriptOfCard(card)]).length > 1
            ? mostMissedCharacter(word, card, reviews)
            : null,
      };
    })
    .sort((a, b) => b.lapses - a.lapses || a.word.order - b.word.order);
}

// What a card asks, in a few words.
const KIND_KEYS = {
  meaning: 'leech.kindMeaning',
  pinyin: 'leech.kindPinyin',
  tone: 'leech.kindTone',
  writing: 'leech.kindWriting',
};
const kind = (type) => t(KIND_KEYS[type]);

// "writing · forgotten 7 times · 習 missed 5 of 9 times · suspended"
export function describeLeech(leech) {
  const { missedChar } = leech;
  return (
    t('leech.forgotten', { kind: kind(leech.card.type), count: leech.lapses }) +
    (missedChar ? ` · ${t('leech.missedChar', { char: missedChar.char, missed: missedChar.missed, count: missedChar.of })}` : '') +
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

// The leeches as a list for a spreadsheet: one line each with tabs between
// the columns, under a line of captions.
//
// formatPinyin: turns stored pinyin into tone marks (wordList.js)
export function leechList(leeches, scriptOf, formatPinyin) {
  const lines = leeches.map((leech) =>
    [
      charactersOf(leech, scriptOf),
      formatPinyin(leech.word.pinyin),
      // A tab or line break inside a meaning would break the columns.
      leech.word.definition.replace(/\s+/g, ' '),
      kind(leech.card.type),
      leech.lapses,
      leech.missedChar ? leech.missedChar.char : '',
    ].join('\t'),
  );
  return [t('leech.listCaptions'), ...lines].join('\n') + '\n';
}

// The leeches as a request to put to an AI model, for mnemonics. The app
// sends nothing anywhere: the text is for the learner to paste where they
// like.
export function leechPrompt(leeches, scriptOf, formatPinyin) {
  // One line per word, with everything forgotten about it.
  const byWord = new Map();
  for (const leech of leeches) {
    const key = `${leech.word.id} ${charactersOf(leech, scriptOf)}`;
    byWord.set(key, [...(byWord.get(key) || []), leech]);
  }
  const lines = [...byWord.values()].map((group) => {
    const [{ word }] = group;
    const trouble = group
      .map((leech) =>
        leech.missedChar
          ? t('leech.promptTroubleChar', { kind: kind(leech.card.type), count: leech.lapses, char: leech.missedChar.char })
          : t('leech.promptTrouble', { kind: kind(leech.card.type), count: leech.lapses }),
      )
      .join('; ');
    return t('leech.promptWord', {
      word: charactersOf(group[0], scriptOf),
      pinyin: formatPinyin(word.pinyin),
      meaning: word.definition.replace(/\s+/g, ' '),
      trouble,
    });
  });
  return [t('leech.promptStart'), '', ...lines, '', t('leech.promptAsk')].join('\n') + '\n';
}
