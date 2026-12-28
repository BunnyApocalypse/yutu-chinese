// Decides what to review next, and suggests a grade for a finished word.
//
// Everything here is plain calculation: no database, no page, and the current
// time is always passed in. That makes it easy to test with made-up dates.
//
// Times are in milliseconds since 1970, the same as Date.now().

import { AGAIN, HARD, GOOD, RELEARNING } from './scheduler.js';
import { t } from './text.js';

// The four kinds of card a word can have, in the order they are introduced
// for a new word: recognizing it first, producing it last.
//   meaning: shown the characters, recall the meaning
//   pinyin:  shown the characters, recall the reading
//   tone:    shown the characters, give the tone of each
//   writing: shown the meaning, write the characters
export const CARD_TYPES = ['meaning', 'pinyin', 'tone', 'writing'];

// How many words may be seen for the first time per day, unless the setting
// says otherwise.
export const DEFAULT_NEW_WORDS_PER_DAY = 5;

// Cards of the same word give each other's answers away: a writing card ends
// by showing the pinyin, and the other three show the characters. So after
// any card of a word is reviewed, the word's other cards wait this long. So
// do a sentence's and the word in its gap (relatedWords).
export const SIBLING_GAP_MS = 3 * 60 * 1000;

export function cardId(wordId, type) {
  return `${wordId}#${type}`;
}

// The kinds of card that are learned separately in each script. Writing 学习
// says little about writing 學習, so each has a card and a schedule of its
// own. The other kinds ask for a meaning or a reading, which is the same
// whichever script the word is shown in, so they have one card.
export const PER_SCRIPT_TYPES = ['writing'];

// True if this kind of card differs between the scripts for this word. A
// word written the same in both has one card of every kind.
function isPerScript(word, type) {
  return PER_SCRIPT_TYPES.includes(type) && word.traditional !== word.simplified;
}

// The ID of a word's card of one kind in one script ('traditional' or
// 'simplified'). The traditional card has the plain ID, just as a word's own
// ID is built on its traditional form; the simplified one, where it is a
// separate card, has "#simplified" added.
export function cardIdFor(word, type, script) {
  const plain = cardId(word.id, type);
  return script === 'simplified' && isPerScript(word, type) ? `${plain}#simplified` : plain;
}

// The ID of a card for a word in the script its cards are not in ("Also
// read simplified", otherScript.js): "#in-simplified" or "#in-traditional"
// added to the meaning, pinyin and tone cards, apart from the word's own
// card of that kind, which asks in its own script. Writing is per script
// anyway, so it is the word's writing card in that script.
export function otherScriptCardId(word, type, script) {
  return type === 'writing' ? cardIdFor(word, type, script) : `${cardId(word.id, type)}#in-${script}`;
}

// Every card ID a word can have, in both scripts.
//
// Worked out once per word and kept (the speed review, 2026-12-03: planning
// Review rebuilt every word's list at every card, a third of a grade's time
// on a tablet with 3,000 words). A WeakMap holds each word's list by the
// word object itself and lets it go when the word is no longer used; the
// list is made again if the word's ID or forms have changed since. The list
// is frozen: it is shared, so changing it would change it for everyone.
const cardIdsKept = new WeakMap();

export function allCardIds(word) {
  const kept = cardIdsKept.get(word);
  if (kept && kept.id === word.id && kept.traditional === word.traditional && kept.simplified === word.simplified) {
    return kept.ids;
  }
  const ids = Object.freeze(cardIdsOf(word));
  cardIdsKept.set(word, { id: word.id, traditional: word.traditional, simplified: word.simplified, ids });
  return ids;
}

function cardIdsOf(word) {
  const other = word.traditional === word.simplified
    ? []
    : CARD_TYPES.flatMap((type) => [
        otherScriptCardId(word, type, 'traditional'),
        otherScriptCardId(word, type, 'simplified'),
      ]);
  return [
    ...new Set([
      ...CARD_TYPES.flatMap((type) => [
        cardIdFor(word, type, 'traditional'),
        cardIdFor(word, type, 'simplified'),
      ]),
      ...other,
    ]),
  ];
}

// The IDs of a word's cards of one kind, in both scripts and in the other
// script ("Also read"): what Start over acts on.
export function cardIdsOfKind(word, type) {
  return allCardIds(word).filter((id) => id.startsWith(cardId(word.id, type)));
}

// The script a writing card is in, going by its ID (see cardIdFor).
export function scriptOfCardId(id) {
  return id.endsWith('#simplified') ? 'simplified' : 'traditional';
}

// The lowest and highest IDs a word's cards can have, for reading all of them
// from the database at once (an IDBKeyRange in db.js): every card ID is the
// word's ID, '#' and more. '￿' sorts after any character in an ID.
export function cardIdBounds(wordId) {
  return [`${wordId}#`, `${wordId}#￿`];
}

// The study day starts at 4:00 in the morning rather than midnight (as in
// Anki), so a late-night session still counts toward the same day.
const DAY_START_HOUR = 4;

// The moment the current study day began.
export function startOfStudyDay(now) {
  const start = new Date(now);
  start.setHours(DAY_START_HOUR, 0, 0, 0);
  if (start.getTime() > now) {
    start.setDate(start.getDate() - 1);
  }
  return start.getTime();
}

// When a card was last reviewed. Cards saved before `lastReviewedAt` existed
// only have the time inside their FSRS state, as text.
export function lastReviewOf(card) {
  return card.lastReviewedAt ?? Date.parse(card.fsrsState.last_review);
}

// A word in the app is either waiting or learned. It is learned once it has
// been through the Learn tab (which sets its `learnedAt`), or has any studied
// card (words from before there was a Learn tab). Only learned words are
// reviewed.
export function isLearned(word, studiedCards) {
  return word.learnedAt !== undefined || studiedCards.length > 0;
}

// The sentences waiting in the Learn tab that wait for the word in their
// gap (the owner, 2026-11-22): a sentence whose `cloze` is written like one
// of `words` (by its traditional characters, in any reading) that is still
// waiting itself comes only once that word is learned. A gap word not among
// `words` holds nothing back. Returns a Set of the sentences' IDs.
//
// cards: a Map from card ID to card, as for planSession
export function heldForGapWord(words, cards) {
  const studiedOf = (word) => allCardIds(word).map((id) => cards.get(id)).filter(Boolean);
  const waitingWords = new Set(
    words.filter((word) => word.kind !== 'sentence' && !isLearned(word, studiedOf(word))).map((word) => word.traditional),
  );
  return new Set(
    words
      .filter(
        (word) =>
          word.kind === 'sentence' &&
          word.cloze &&
          waitingWords.has(word.cloze.traditional) &&
          !isLearned(word, studiedOf(word)),
      )
      .map((word) => word.id),
  );
}

// The word the Learn tab teaches next: the first one waiting, in the order
// of `order`. Returns null if none is waiting.
//
// cards: a Map from card ID to card, as for planSession
export function nextToLearn(words, cards) {
  const waiting = words.filter(
    (word) => !isLearned(word, allCardIds(word).map((id) => cards.get(id)).filter(Boolean)),
  );
  return waiting.sort((a, b) => a.order - b.order)[0] || null;
}

// Looks at the learned words and their cards and reports what there is to
// review.
//
// words: list of word records, each with an `id` and an `order`
// cards: a Map from card ID (see cardIdFor above) to card. A card that isn't
//        in the map has never been studied.
// now:   the current time
// options:
//   newWordsPerDay: how many cards may be started again in another script
//                   per day (see below). For new words it is only a goal,
//                   which the Learn tab shows; nothing here enforces it.
//   enabledTypes:   the card types switched on, e.g. ['meaning', 'writing']
//   catalog:        optional; which cards a word can have (cardCatalog.js),
//                   any of:
//     hasCardType(word, type): false for a word that can't have that kind
//                   of card (default: every kind)
//     scriptOf(word): the script the word is studied in, 'traditional' (the
//                   default) or 'simplified'
//     otherCardsOf(word): its cards in the other script, { script, types },
//                   or null (the default)
//
// A card that was learned in the other script only (see PER_SCRIPT_TYPES) is
// learned again in this one, as if new: after someone who studied simplified
// switches to traditional, say. Such cards are limited to newWordsPerDay a
// day (less the words learned that day) and come in the order they were
// first learned. So are the cards a word brought over from Anki or
// Skritter has no history for (its `importedAt`, see ankiImport.js and
// skritterImport.js), such as its writing card: otherwise a thousand words
// from Anki would bring a thousand new writing cards on the first day.
//
// A word's new cards come one at a time, each kind in turn (meaning, pinyin,
// tone, writing), but each word starts at a different kind
// (startingTypeFirst).
//
// Returns:
//   next:         { word, type, card } to review now (card is null for a card
//                 never studied), or null if there is nothing to do right now
//   dueCount:     how many studied cards are due now
//   newCardCount: how many never-studied cards are waiting for learned words
//   cardsByWord:  a Map of how many of those two each word has, by its ID
//                 (none for a word with neither)
//   newWordsLeftToday: how many cards to be learned again in another script
//                 (or of words from Anki) can still be started today
//   fromAnki:     true if some of those are cards of words from Anki
//   learnedToday: how many words were learned (or first studied) today
//   waitingCount: how many words are waiting to be learned
//   nextDueAt:    when something next becomes available, or null
//   nextHeldBack: true if that next card is ready but held back by another
//                 card of its word just reviewed (SIBLING_GAP_MS), for
//                 saying why nothing is shown although cards exist
//   reviewedToday: how many cards were reviewed this study day
//   laterToday:   how many cards become available later this study day
//   tomorrow:     how many cards become available on the next study day
// The kinds of card a word can have, in the order its new cards come: the
// standard order, but started at a different kind for each word, going round
// by the word's place in the learning order (`order`) and carrying on from
// the end to the start. So the first Review after learning a few words mixes
// kinds, instead of only meaning cards with writing last of all (the owner,
// 2026-10-20, after tester 3). The same on every device, since `order` is.
export function startingTypeFirst(word, types) {
  if (types.length === 0) {
    return types;
  }
  // `order` may be negative (a word put first, orderForStudyingNext).
  const start = ((Math.round(word.order) % types.length) + types.length) % types.length;
  return [...types.slice(start), ...types.slice(0, start)];
}

// Words whose cards give each other's answers away although they are not one
// word: a sentence and the word it asks for in its gap (its `cloze`), such as
// an example sentence added with its word (addExampleSentences). Both start
// when the word is learned and go through the same first steps, so without
// this they came up one right after the other (the owner, 2026-11-16).
// Returns a Map from a word's ID to the IDs of those related to it, both
// ways; the gap word is found by its characters, in any reading.
export function relatedWords(words) {
  const byCharacters = new Map();
  for (const word of words) {
    if (word.kind !== 'sentence') {
      byCharacters.set(word.traditional, [...(byCharacters.get(word.traditional) ?? []), word.id]);
    }
  }
  const related = new Map();
  const link = (from, to) => related.set(from, [...(related.get(from) ?? []), to]);
  for (const word of words) {
    if (word.kind === 'sentence' && word.cloze) {
      for (const id of byCharacters.get(word.cloze.traditional) ?? []) {
        link(word.id, id);
        link(id, word.id);
      }
    }
  }
  return related;
}

export function planSession(words, cards, now, options) {
  // beyondLeechBudget (optional, Review's): card → true if it is a leech
  // beyond the day's budget (withinLeechBudget in leeches.js); left out, no
  // card is.
  const { newWordsPerDay, enabledTypes, catalog = {}, beyondLeechBudget = () => false } = options;
  const { hasCardType = () => true, scriptOf = () => 'traditional', otherCardsOf = () => null } = catalog;
  const dayStart = startOfStudyDay(now);
  // A study day is not always 24 hours (summer time), so the next one's
  // start is found from a moment well inside it.
  const tomorrowStart = startOfStudyDay(dayStart + 36 * 60 * 60 * 1000);
  const dayAfterStart = startOfStudyDay(tomorrowStart + 36 * 60 * 60 * 1000);
  // Introduce a word's cards in the standard order, whatever order the
  // enabled types were given in (each word starting at its own kind,
  // startingTypeFirst).
  const types = CARD_TYPES.filter((type) => enabledTypes.includes(type));

  const due = [];
  const newForKnownWords = [];
  const toLearnAgain = [];
  let waitingCount = 0;
  let nextDueAt = null;
  let nextHeldBack = false;
  let introducedToday = 0;
  let newCardCount = 0;
  // Each word's never-studied cards, by its ID (cardsByWord).
  const newOfWord = new Map();
  let reviewedToday = 0;
  let laterToday = 0;
  let tomorrow = 0;

  // Called once for each card that is not available yet; `heldBack` if
  // only another card of its word keeps it waiting.
  const noteAvailableAt = (time, heldBack = false) => {
    if (nextDueAt === null || time < nextDueAt) {
      nextDueAt = time;
      nextHeldBack = heldBack;
    }
    if (time < tomorrowStart) {
      laterToday += 1;
    } else if (time < dayAfterStart) {
      tomorrow += 1;
    }
  };

  // All of each word's studied cards, including types now switched off:
  // they still count for when the word was introduced and last seen.
  // That goes for cards in the other script too.
  const studiedOf = new Map(words.map((word) => [word.id, allCardIds(word).map((id) => cards.get(id)).filter(Boolean)]));
  // A sentence and the word in its gap hold each other back too
  // (relatedWords): when either was last reviewed, by the other's ID.
  const related = relatedWords(words);
  const relatedSeenOf = (word) => {
    const seen = (related.get(word.id) ?? []).flatMap((id) => studiedOf.get(id).map(lastReviewOf));
    return seen.length > 0 ? Math.max(...seen) : null;
  };

  const inListOrder = [...words].sort((a, b) => a.order - b.order);
  for (const word of inListOrder) {
    const studied = studiedOf.get(word.id);
    const relatedSeen = relatedSeenOf(word);
    // How long a card is held back after its word's other cards (and a
    // related sentence's or word's) were reviewed.
    const holdUntil = (card) => {
      const seen = studied.filter((other) => other !== card).map(lastReviewOf);
      if (relatedSeen !== null) {
        seen.push(relatedSeen);
      }
      return seen.length > 0 ? Math.max(...seen) + SIBLING_GAP_MS : 0;
    };
    reviewedToday += studied.filter((card) => lastReviewOf(card) >= dayStart).length;
    const wanted = startingTypeFirst(word, types.filter((type) => hasCardType(word, type)));
    const script = scriptOf(word);
    const otherScript = script === 'traditional' ? 'simplified' : 'traditional';
    // The word's card of a kind in the script studied, and in the other one
    // if that is a separate card.
    const cardOf = (type) => cards.get(cardIdFor(word, type, script));
    const otherCardOf = (type) =>
      isPerScript(word, type) ? cards.get(cardIdFor(word, type, otherScript)) : undefined;

    if (!isLearned(word, studied)) {
      waitingCount += 1;
      continue;
    }
    // A card begun today in this script, of a word known in the other one,
    // uses up one of the day's new words just as a new word does. So does a
    // card begun today of a word brought over from Anki with older cards.
    const imported = word.importedAt !== undefined && studied.length > 0;
    const firstStudied = Math.min(...studied.map((card) => card.firstReviewedAt));
    const learnedAgainToday = CARD_TYPES.some((type) => {
      const card = cardOf(type);
      const other = otherCardOf(type);
      return (
        card &&
        card.firstReviewedAt >= dayStart &&
        ((other && other.firstReviewedAt < card.firstReviewedAt) || (imported && firstStudied < dayStart))
      );
    });
    // A word counts for the day it was learned, or first studied.
    const firstSeen = Math.min(word.learnedAt ?? Infinity, ...studied.map((card) => card.firstReviewedAt));
    if (firstSeen >= dayStart || learnedAgainToday) {
      introducedToday += 1;
    }

    let offeredNewCard = false;
    for (const type of wanted) {
      const card = cardOf(type);
      // The word's other cards hold this one back for a while after a review.
      const heldUntil = holdUntil(card);

      if (card) {
        const availableAt = Math.max(card.due, heldUntil);
        if (availableAt <= now) {
          due.push({ word, type, card });
        } else {
          noteAvailableAt(availableAt, heldUntil > card.due);
        }
      } else if (otherCardOf(type)) {
        toLearnAgain.push({
          word,
          type,
          heldUntil,
          learnedAt: otherCardOf(type).firstReviewedAt,
        });
      } else if (imported) {
        toLearnAgain.push({ word, type, heldUntil, learnedAt: firstStudied, imported: true });
      } else {
        newCardCount += 1;
        newOfWord.set(word.id, (newOfWord.get(word.id) ?? 0) + 1);
        // Only the word's next new card is on offer; the rest wait their turn.
        if (offeredNewCard) {
          continue;
        }
        offeredNewCard = true;
        if (heldUntil <= now) {
          newForKnownWords.push({ word, type, card: null });
        } else {
          noteAvailableAt(heldUntil, true);
        }
      }
    }

    // Its cards in the other script, for a word whose forms were learned
    // there (otherScript.js): as its own cards, after them.
    const other = otherCardsOf(word);
    for (const type of other?.types ?? []) {
      const card = cards.get(otherScriptCardId(word, type, other.script));
      const heldUntil = holdUntil(card);
      const entry = { word, type, card: card ?? null, script: other.script, other: true };
      if (card) {
        const availableAt = Math.max(card.due, heldUntil);
        if (availableAt <= now) {
          due.push(entry);
        } else {
          noteAvailableAt(availableAt, heldUntil > card.due);
        }
      } else {
        newCardCount += 1;
        newOfWord.set(word.id, (newOfWord.get(word.id) ?? 0) + 1);
        if (offeredNewCard) {
          continue;
        }
        offeredNewCard = true;
        if (heldUntil <= now) {
          newForKnownWords.push(entry);
        } else {
          noteAvailableAt(heldUntil, true);
        }
      }
    }
  }

  // The order (the owner, 2026-12-10), each group longest overdue first:
  // 1. Cards forgotten today and not yet answered right again (FSRS's
  //    relearning step, 10 minutes after the miss). Getting a missed card
  //    right again in the same sitting is what makes it stick ("successive
  //    relearning" in the research); longest overdue first alone put them
  //    behind every card due earlier, so they seldom came back the same
  //    day and then led the next day's sitting (measured on the owner's
  //    history: 146 of 913).
  // 2. Every other card due.
  // 3. Leeches beyond the day's budget (leechesMissedToday in leeches.js):
  //    once that many leeches were missed today, the others wait until the
  //    rest are done, a missed one included.
  const missedToday = (card) => card.fsrsState?.state === RELEARNING && lastReviewOf(card) >= dayStart;
  const group = (entry) => (beyondLeechBudget(entry.card) ? 3 : missedToday(entry.card) ? 1 : 2);
  const groups = new Map(due.map((entry) => [entry, group(entry)]));
  due.sort((a, b) => groups.get(a) - groups.get(b) || a.card.due - b.card.due);

  const newWordsLeftToday = Math.min(
    toLearnAgain.length,
    Math.max(0, newWordsPerDay - introducedToday),
  );

  // Cards to learn again in this script: in the order first learned, leaving
  // out those held back just now by another card of their word.
  toLearnAgain.sort((a, b) => a.learnedAt - b.learnedAt);
  const againNow = toLearnAgain.filter((entry) => entry.heldUntil <= now);
  if (newWordsLeftToday > 0) {
    for (const entry of toLearnAgain.filter((held) => held.heldUntil > now)) {
      noteAvailableAt(entry.heldUntil, true);
    }
  }

  let next = null;
  if (due.length > 0) {
    next = due[0];
  } else if (newForKnownWords.length > 0) {
    next = newForKnownWords[0];
  } else if (newWordsLeftToday > 0 && againNow.length > 0) {
    next = { word: againNow[0].word, type: againNow[0].type, card: null };
  }

  const cardsByWord = new Map(newOfWord);
  for (const entry of due) {
    cardsByWord.set(entry.word.id, (cardsByWord.get(entry.word.id) ?? 0) + 1);
  }

  return {
    next,
    dueCount: due.length,
    newCardCount,
    cardsByWord,
    newWordsLeftToday,
    fromAnki: toLearnAgain.some((entry) => entry.imported),
    learnedToday: introducedToday,
    waitingCount,
    nextDueAt,
    nextHeldBack,
    reviewedToday,
    laterToday,
    tomorrow,
  };
}

// The cards to go through again as practice once Review is done (tester 4,
// 2026-10-27: with few cards, the day's were over too soon; the owner chose
// practice that saves nothing, today's cards first, then all of them).
//
// words:   the words studied (the deck chosen)
// cards:   a Map from card ID to card, as for planSession
// options: which:          'today', the cards reviewed this study day, those
//                          missed today first; or 'all', every card studied,
//                          the most likely to be forgotten first
//          missedToday:    a Set of the IDs of cards graded Again today
//          retrievability(card): the chance, 0 to 1, that the card is still
//                          remembered now (scheduler.js)
//          catalog:        as for planSession
//
// Returns [{ word, type, card }], in the order to practice them.
export function practiceCards(words, cards, now, options) {
  const { which, missedToday = new Set(), retrievability = () => 1, catalog = {} } = options;
  const { hasCardType = () => true, scriptOf = () => 'traditional', otherCardsOf = () => null } = catalog;
  const dayStart = startOfStudyDay(now);
  const found = [];
  for (const word of words) {
    for (const type of CARD_TYPES) {
      // Only the card in the script studied, of a kind switched on and not
      // suspended: the card Review would show.
      const card = cards.get(cardIdFor(word, type, scriptOf(word)));
      if (!card || !hasCardType(word, type)) {
        continue;
      }
      if (which === 'today' && lastReviewOf(card) < dayStart) {
        continue;
      }
      found.push({ word, type, card });
    }
    // Its cards in the other script, as for planSession.
    const other = otherCardsOf(word);
    for (const type of other?.types ?? []) {
      const card = cards.get(otherScriptCardId(word, type, other.script));
      if (!card || (which === 'today' && lastReviewOf(card) < dayStart)) {
        continue;
      }
      found.push({ word, type, card, script: other.script, other: true });
    }
  }
  if (which === 'today') {
    // Missed first, then in the order reviewed.
    const missed = (entry) => (missedToday.has(entry.card.id) ? 0 : 1);
    return found.sort((a, b) => missed(a) - missed(b) || lastReviewOf(a.card) - lastReviewOf(b.card));
  }
  const chance = new Map(found.map((entry) => [entry, retrievability(entry.card)]));
  return found.sort((a, b) => chance.get(a) - chance.get(b));
}

// The steps of the lesson a word is taught by (see "The lesson for a new
// word" in review.js):
//   'meet':    look at the word: its characters, reading and meaning. Only
//              when the word is new altogether (the Learn tab), not when just
//              its writing card is.
//   'tone':    give each character's tone, as practice. Left out if tone
//              cards are switched off or the word cannot have one.
//   'trace':   write over the outline, each stroke being shown until it is
//              written
//   'outline': write over the outline, without the strokes being shown
//   'test':    write it from memory. In Review this is the writing card
//              proper, and the only step that is graded; in the Learn tab it
//              is practice, and nothing is graded (the owner, 2026-10-16).
// The three writing steps are left out if writing cards are switched off or
// the word cannot be written.
export function lessonSteps({ newWord = false, toneCardsOn, canHaveToneCard, canBeWritten = true }) {
  return [
    ...(newWord ? ['meet'] : []),
    ...(toneCardsOn && canHaveToneCard ? ['tone'] : []),
    ...(canBeWritten ? ['trace', 'outline', 'test'] : []),
  ];
}

// The steps of a sentence's lesson in the Learn tab (the owner, 2026-11-22),
// all practice:
//   'meet':    a look at the sentence, its reading and its meaning
//   'read':    the sentence alone, to read; a tap shows the reading and
//              meaning (its meaning card, not graded)
//   'outline': its word to fill in written over the outline, in the gap
//   'test':    the same from memory
// The two writing steps only when it has a word to fill in and its writing
// card asks for that word (`canWriteGap`); a writing card asking for the
// whole sentence is first tried in Review.
export function sentenceLessonSteps({ canWriteGap }) {
  return ['meet', 'read', ...(canWriteGap ? ['outline', 'test'] : [])];
}

// A character counts as missed when its mistakes exceed this share of its
// strokes...
const MISSED_MISTAKE_SHARE = 0.25;
// ...but one slip is always forgiven, however few strokes it has.
const MISTAKES_ALWAYS_FORGIVEN = 1;

// Proposes a verdict for one character that was just written: true if it
// counts as passed, false if missed. You can overrule it.
//
// mistakes:  wrong strokes on this character, over all attempts
// strokes:   number of strokes the character has
// hintShown: the next stroke was flashed as a hint, after repeated misses
//            or asked for with a long hold (gestures.js)
// peeked:    the outline or the animation was used, or the character was
//            started over after the answer had been shown
// hintCountsAs: the setting of that name: 'missed' (the default) to judge a
//            character with a hint as missed, 'hard' to let it pass, with the
//            word's grade then at best Hard (suggestGrade). The owner,
//            2026-10-15.
export function judgeChar({ mistakes, strokes, hintShown, peeked, hintCountsAs = 'missed' }) {
  if (peeked || (hintShown && hintCountsAs !== 'hard')) {
    return false;
  }
  const allowed = Math.max(MISTAKES_ALWAYS_FORGIVEN, strokes * MISSED_MISTAKE_SHARE);
  return mistakes <= allowed;
}

// Suggests a grade for a word that was just written.
//
// passedPerChar:    the verdict on each character (true = passed)
// suggestedPerChar: the verdict judgeChar proposed for each (true = passed)
// hintPerChar:      true where a hint was shown (see judgeChar)
//
// One missed character fails the whole word. A hint, or a character judged
// missed that you counted as passed, makes it Hard at best. Mistakes alone
// don't: a character within its allowance is Good however many strokes were
// refused (the owner, 2026-11-05: about half their characters known had a
// refused stroke, and they overruled the Hard that suggested about half the
// time, whatever the number of mistakes or the time taken).
// "Easy" is never suggested; that is for you to choose.
export function suggestGrade({ passedPerChar, suggestedPerChar = [], hintPerChar = [] }) {
  if (passedPerChar.includes(false)) {
    return AGAIN;
  }
  if (hintPerChar.includes(true) || suggestedPerChar.includes(false)) {
    return HARD;
  }
  return GOOD;
}

// The same for a tone card: one wrong tone fails it.
export function suggestToneGrade(passedPerChar) {
  return passedPerChar.every(Boolean) ? GOOD : AGAIN;
}

// Describes a length of time briefly, for the grade buttons: "10m", "3d".
export function formatInterval(milliseconds) {
  const minutes = milliseconds / 60000;
  if (minutes < 1) return t('interval.underAMinute');
  if (minutes < 60) return t('interval.minutes', { count: Math.round(minutes) });
  const hours = minutes / 60;
  if (hours < 24) return t('interval.hours', { count: Math.round(hours) });
  const days = hours / 24;
  if (days < 30) return t('interval.days', { count: Math.round(days) });
  const months = days / 30;
  if (months < 12) return t('interval.months', { count: Math.round(months * 10) / 10 });
  return t('interval.years', { count: Math.round((days / 365) * 10) / 10 });
}
