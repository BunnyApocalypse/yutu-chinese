// What the offer of the new HSK decks (hskOffer.js) is worked out from: the
// plain calculation, tested in tests/newHskDecks.test.js. Since 2026-12-28 the
// HSK 3.0 decks go by the syllabus of November 2025 ('hsk-2025'), and those
// with decks of the list before ('hsk-3.0') are offered the new ones.

import { READY_MADE_LISTS } from './decks.js';
import { listTag, entryId } from './words.js';
import { isLearned, allCardIds } from './session.js';

export const OLD_LIST = 'hsk-3.0';
export const NEW_LIST = 'hsk-2025';

// The levels whose old deck is among `decks` and whose new one is not (it may
// have come from another device), the lowest first: ['1', '2'].
export function levelsToOffer(decks) {
  const ids = new Set(decks.map((deck) => deck.id));
  return READY_MADE_LISTS.find(({ id }) => id === NEW_LIST).levels.filter(
    (level) => ids.has(listTag(OLD_LIST, level)) && !ids.has(listTag(NEW_LIST, level)),
  );
}

// "Learn the new decks' words first": the words of `levels` still to be
// learned, put before every other word in the order of the list.
//
// entries: the new list (parseReadyList in words.js)
// cards:   a Map from card ID to card
//
// Returns the word records with their new `order`.
export function wordsPutFirst(entries, levels, words, cards) {
  const byId = new Map(words.map((word) => [word.id, word]));
  const waiting = entries
    .filter((entry) => levels.includes(entry.level))
    .map((entry) => byId.get(entryId(entry)))
    .filter((word) => word && !isLearned(word, allCardIds(word).map((id) => cards.get(id)).filter(Boolean)));
  const lowest = words.reduce((least, word) => Math.min(least, word.order), 0);
  return waiting.map((word, index) => ({ ...word, order: lowest - waiting.length + index }));
}

// What Learn and Review have to be set to so that the new decks are studied
// where the old ones were chosen: a word only in a new deck would otherwise
// never come up there. Learn has one deck, so the new one takes its place, if
// its words are to come first; Review has several, so the new ones join them.
//
// Returns the settings to change ({} if none).
export function settingsForNewDecks(settings, levels, first) {
  const newDeckFor = (deckId) => {
    const level = levels.find((each) => {
      const old = listTag(OLD_LIST, each);
      return deckId === old || deckId.startsWith(`${old}/`);
    });
    return level && listTag(NEW_LIST, level);
  };
  const changes = {};
  const learnFrom = newDeckFor(settings.studyDeck);
  if (first && learnFrom) {
    changes.studyDeck = learnFrom;
  }
  const joining = settings.reviewDecks.map(newDeckFor).filter((id) => id && !settings.reviewDecks.includes(id));
  if (joining.length > 0) {
    changes.reviewDecks = [...new Set([...settings.reviewDecks, ...joining])];
  }
  return changes;
}
