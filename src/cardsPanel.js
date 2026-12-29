// Managing cards in the Decks tab: the "Cards" fold-out of a word's pop-up
// panel, which shows how each of the word's cards stands, and the bar for
// doing one thing to several words at once. The page side of
// cardManager.js; wordsPanel.js sets it up and owns the list of words.

import { putAll, removeWords, startCardsOver, saveKnown, randomId } from './db.js';
import { CARD_TYPES, allCardIds, cardIdsOfKind, formatInterval } from './session.js';
import { cardsOfWord, withStartedOver, markedKnown } from './cardManager.js';
import { withoutBookkeeping } from './wordRecord.js';
import { fillDeckSelect } from './decksPanel.js';
import { deckButtonFor } from './deckChooser.js';
import { withDeck, withoutDecks, deckWithInside, readyMadeDeck } from './decks.js';
import { ask } from './confirm.js';
import { t } from './text.js';

const byId = (id) => document.getElementById(id);

const KIND_NAMES = { meaning: 'cards.kindMeaning', pinyin: 'cards.kindPinyin', tone: 'cards.kindTone', writing: 'cards.kindWriting' };
const START_OVER_QUESTIONS = {
  meaning: 'cards.startOverQuestionMeaning',
  pinyin: 'cards.startOverQuestionPinyin',
  tone: 'cards.startOverQuestionTone',
  writing: 'cards.startOverQuestionWriting',
};
const SCRIPT_NAMES = { traditional: 'cards.traditional', simplified: 'cards.simplified' };

// Sets up the fold-out and the bar.
//
// getWords, getCards, getDecks, getSettings: what the tab has read
// getReviewsOf(word): a promise for the word's review records
// scriptOf(word): the script a word is studied in
// getListed():    the words the list shows at the moment, all of them
// showList():     shows the list of words again
// afterChange():  call after saving anything; reads everything afresh,
//                 shows the list again and tells the rest of the app
// onWordChanged(word): the word open in the pop-up panel was changed here
// canAct():       false in Review and Learn: the fold-out then shows the
//                 facts without its buttons
//
// Returns:
//   showCardsOf(word): fills the fold-out for the word being opened, with
//                      Start over and Suspend or Resume on each card
//   clear():           empties it until then
//   selecting():      true while words are being selected
//   isSelected(word), toggle(word): for the list's rows
//   refresh():         call when the list has been shown again
export function createCardsPanel({
  getWords,
  getCards,
  getDecks,
  getSettings,
  getReviewsOf,
  scriptOf,
  getListed,
  getListDeck,
  showList,
  afterChange,
  onWordChanged,
  canAct,
}) {
  // ---- One word's cards ----

  const cardList = byId('edit-cards');
  const knowButton = byId('know-word-button');
  const cardsSummary = byId('edit-cards-summary');
  let openWord = null;

  // "due in 3d", "due now", "new"
  function describeDue(card, now) {
    if (!card) {
      return t('cards.notStudied');
    }
    return card.due <= now ? t('cards.dueNow') : t('cards.dueIn', { wait: formatInterval(card.due - now) });
  }

  async function showCardsOf(word) {
    openWord = word;
    const reviews = await getReviewsOf(word);
    if (openWord !== word) {
      return; // another word was opened meanwhile
    }
    const now = Date.now();
    const both = getSettings().bothScripts;
    // On a page opened from Review or Learn, the facts only: Start over,
    // Suspend and "I know this word" there would change the card on screen
    // behind the study's back (and skip Learn's Undo). The strip under the
    // grades does those jobs there.
    const acting = canAct();
    byId('edit-cards-start-over-hint').hidden = !acting;
    const rows = cardsOfWord(word, getCards(), reviews, scriptOf(word)).map((entry) => {
      const item = document.createElement('li');
      const name = document.createElement('b');
      // The script is only named for a card in the other one than is studied.
      name.textContent =
        entry.script !== scriptOf(word) || (both && entry.type === 'writing')
          ? t('cards.kindInScript', { kind: t(KIND_NAMES[entry.type]), script: t(SCRIPT_NAMES[entry.script]) })
          : t(KIND_NAMES[entry.type]);
      const facts = [
        describeDue(entry.card, now),
        entry.card ? t('cards.reviews', { count: entry.reviewCount }) : '',
        entry.lapses > 0 ? t('cards.forgotten', { count: entry.lapses }) : '',
      ].filter(Boolean);
      const text = document.createElement('span');
      text.textContent = ` ${facts.join(' · ')}`;
      // "Suspended" by the name, in the color of notes: which card is off
      // shows at a glance, and the buttons stay plain (the owner asked about
      // coloring them, 2026-10-17; red and green mean missed and passed).
      item.classList.toggle('suspended', entry.suspended);
      item.append(name);
      if (entry.suspended) {
        const mark = document.createElement('em');
        mark.className = 'card-suspended';
        mark.textContent = t('cards.suspended');
        item.append(mark);
      }
      // Start over (a studied card) and Suspend or Resume, on a line of
      // their own under the facts (the owner, 2026-10-17: one list for both,
      // in place of a second fold-out with a checkbox per kind; "Resume"
      // since it is about as long as "Suspend").
      const buttons = document.createElement('div');
      buttons.className = 'card-row-buttons';
      const button = (label, act) => {
        const made = document.createElement('button');
        made.type = 'button';
        made.className = 'small';
        made.textContent = label;
        made.addEventListener('click', act);
        buttons.append(made);
      };
      if (entry.card) {
        button(t('cards.startOver'), () => startOver(entry.type));
      }
      button(t(entry.suspended ? 'cards.resume' : 'cards.suspend'), () => setSuspended(entry.type, !entry.suspended));
      item.append(text);
      if (acting) {
        item.append(buttons);
      }
      return item;
    });
    cardList.replaceChildren(...rows);
    // Said on the fold-out while it is closed.
    const suspendedCount = (word.suspended || []).length;
    cardsSummary.textContent = suspendedCount > 0 ? t('cards.summarySuspended', { count: suspendedCount }) : t('cards.summary');
    // Only offered while a card of a kind that is switched on is still new.
    knowButton.hidden = !acting || markedKnown(word, getCards(), getSettings().enabledTypes, scriptOf(word), now, randomId).cards.length === 0;
  }

  // Reads everything afresh and shows the open word's cards again.
  async function afterWordChange() {
    const id = openWord.id;
    await afterChange();
    const word = getWords().find((entry) => entry.id === id);
    if (word) {
      onWordChanged(word);
      await showCardsOf(word);
    }
  }

  async function startOver(type) {
    const confirmed = await ask({
      question: t(START_OVER_QUESTIONS[type]),
      detail: t('review.startOverDetail'),
      yes: t('cards.startOver'),
      danger: true,
    });
    if (!confirmed) {
      return;
    }
    await startCardsOver(withStartedOver(openWord, type, Date.now()), cardIdsOfKind(openWord, type));
    await afterWordChange();
  }

  // Suspends one kind of card of the open word, or resumes it, at once. A
  // word's writing cards in both scripts go together (leeches.js).
  async function setSuspended(type, on) {
    const { suspended = [], ...rest } = withoutBookkeeping(openWord);
    const kinds = on ? [...new Set([...suspended, type])] : suspended.filter((kind) => kind !== type);
    await putAll('words', [kinds.length > 0 ? { ...rest, suspended: kinds } : rest]);
    await afterWordChange();
  }

  // The words as they are saved when marked as known, for those of `words`
  // that have a card still new.
  function knownEntries(words) {
    const now = Date.now();
    return words
      .map((word) => markedKnown(word, getCards(), getSettings().enabledTypes, scriptOf(word), now, randomId))
      .filter((entry) => entry.cards.length > 0);
  }

  knowButton.addEventListener('click', async () => {
    if (!openWord) {
      return; // the word is still being read (clear)
    }
    // Off until it is saved: a second tap meanwhile saved every review twice,
    // and reviews are never deleted (2026-12-26).
    knowButton.disabled = true;
    try {
      await saveKnown(knownEntries([openWord]));
      await afterWordChange();
    } finally {
      knowButton.disabled = false;
    }
  });

  // ---- Several words at once ----

  const selectButton = byId('select-words-button');
  const bar = byId('bulk-bar');
  const countElement = byId('bulk-count');
  const note = byId('bulk-note');
  const deckSelect = byId('bulk-deck');
  deckButtonFor(deckSelect, { titleKey: 'decks.deckToPutThe', script: () => getSettings().script });
  const moveButton = byId('bulk-move-button');
  let selecting = false;
  // The IDs of the selected words.
  let selected = new Set();

  const selectedWords = () => getWords().filter((word) => selected.has(word.id));

  function showBar() {
    selectButton.textContent = t(selecting ? 'cards.doneSelecting' : 'decks.selectWordsButton');
    bar.hidden = !selecting;
    countElement.textContent = t('cards.selected', { count: selected.size });
    for (const button of bar.querySelectorAll('button[data-needs-selection]')) {
      button.disabled = selected.size === 0;
    }
    // Only the learner's own decks: the ready-made ones are as their lists
    // have them (the owner, 2026-10-18). With none, no row to add to one.
    const own = getDecks().filter((deck) => !readyMadeDeck(deck.id));
    fillDeckSelect(deckSelect, own, []);
    deckSelect.parentElement.hidden = own.length === 0;
    // Moving takes the words out of the deck listed: there is none to take
    // them out of when all words are listed, and a ready-made one keeps them.
    const from = getListDeck();
    moveButton.hidden = !from || readyMadeDeck(from.id) !== null;
  }

  // Starts or stops selecting; `first`, a word to start with selected
  // (holding a row, wordsPanel.js).
  function setSelecting(on, first = null) {
    selecting = on;
    selected = new Set(first ? [first.id] : []);
    note.textContent = '';
    showBar();
    showList();
  }

  selectButton.addEventListener('click', () => setSelecting(!selecting));

  byId('bulk-all-button').addEventListener('click', () => {
    selected = new Set(getListed().map((word) => word.id));
    note.textContent = '';
    showBar();
    showList();
  });

  // Does one thing to the selected words, says what was done, and leaves
  // them selected for the next thing.
  //   work(words): saves the change; returns how many words it changed
  //   done(count): the sentence to show afterwards
  // One at a time: a second tap before the first is saved is let go ("I know
  // these words" saved every review twice, 2026-12-26).
  let working = false;
  async function act(work, done) {
    if (working) {
      return;
    }
    working = true;
    let count;
    try {
      count = await work(selectedWords());
      await afterChange();
    } finally {
      working = false;
    }
    // Words that are gone are no longer selected.
    const there = new Set(getWords().map((word) => word.id));
    selected = new Set([...selected].filter((id) => there.has(id)));
    showBar();
    note.textContent = done(count);
  }

  byId('bulk-know-button').addEventListener('click', () =>
    act(
      async (words) => {
        const entries = knownEntries(words);
        await saveKnown(entries);
        return entries.length;
      },
      (count) =>
        t('cards.markedKnown', { count }),
    ),
  );

  byId('bulk-suspend-button').addEventListener('click', () =>
    act(
      async (words) => {
        await putAll('words', words.map((word) => ({ ...word, suspended: [...CARD_TYPES] })));
        return words.length;
      },
      (count) => t('cards.suspendedAll', { count }),
    ),
  );

  byId('bulk-unsuspend-button').addEventListener('click', () =>
    act(
      async (words) => {
        const suspended = words.filter((word) => (word.suspended || []).length > 0);
        await putAll('words', suspended.map(({ suspended: unused, ...word }) => word));
        return suspended.length;
      },
      (count) => t('cards.resumedAll', { count }),
    ),
  );

  byId('bulk-start-over-button').addEventListener('click', async () => {
    const confirmed = await ask({
      question: t('cards.startOverAllQuestion', { count: selected.size }),
      detail: t('cards.startOverAllDetail'),
      yes: t('cards.startOver'),
      danger: true,
    });
    if (!confirmed) {
      return;
    }
    act(
      async (words) => {
        const now = Date.now();
        for (const word of words) {
          const startedOver = CARD_TYPES.reduce((result, type) => withStartedOver(result, type, now), word);
          await startCardsOver(startedOver, allCardIds(word));
        }
        return words.length;
      },
      (count) => t('cards.startedOverAll', { count }),
    );
  });

  byId('bulk-deck-button').addEventListener('click', () => {
    const deck = getDecks().find((entry) => entry.id === deckSelect.value);
    if (!deck) {
      return;
    }
    act(
      async (words) => {
        const added = words.filter((word) => !(word.decks || []).includes(deck.id));
        await putAll('words', added.map((word) => withDeck(word, deck.id)));
        return added.length;
      },
      (count) => t('cards.putInDeck', { count, deck: deck.name }),
    );
  });

  // Whether two records of a word are in the same decks.
  const sameDecks = (a, b) => [...(a.decks || [])].sort().join() === [...(b.decks || [])].sort().join();

  // Out of the deck listed and every deck inside it (the list shows their
  // words too), and into the one chosen (tester 2's R4, 2026-10-17: moving
  // words from a deck's page; the owner, 2026-10-18). Into a deck inside the
  // one listed, they stay in the list, in that deck.
  moveButton.addEventListener('click', () => {
    const deck = getDecks().find((entry) => entry.id === deckSelect.value);
    const from = getListDeck();
    if (!deck || !from || readyMadeDeck(from.id)) {
      return;
    }
    const inside = deckWithInside(getDecks(), from.id);
    act(
      async (words) => {
        const moved = words
          .map((word) => [word, withDeck(withoutDecks(word, inside), deck.id)])
          .filter(([word, after]) => !sameDecks(word, after))
          .map(([, after]) => after);
        await putAll('words', moved);
        return moved.length;
      },
      (count) => t('cards.moved', { count, deck: deck.name }),
    );
  });

  byId('bulk-remove-button').addEventListener('click', async () => {
    const confirmed = await ask({
      question: t('cards.removeQuestion', { count: selected.size }),
      detail: t('cards.removeDetail'),
      yes: t('edit.remove'),
      danger: true,
    });
    if (!confirmed) {
      return;
    }
    act(
      async (words) => {
        await removeWords(words.map((word) => ({ wordId: word.id, cardIds: allCardIds(word) })));
        return words.length;
      },
      (count) => t('cards.removed', { count }),
    );
  });

  return {
    showCardsOf,
    // Empties the cards part while a word's page waits for the word to be
    // read afresh (wordsPanel.js): until showCardsOf, nothing on it may act
    // on the word opened before, or on none ("I know this word" tapped in
    // that moment marked the word before as known; 2026-11-08, found by
    // cards.browser.js now and then).
    clear() {
      openWord = null;
      cardList.replaceChildren();
      knowButton.hidden = true;
      byId('edit-cards-row').open = false;
    },
    selecting: () => selecting,
    isSelected: (word) => selected.has(word.id),
    toggle(word) {
      if (selected.has(word.id)) {
        selected.delete(word.id);
      } else {
        selected.add(word.id);
      }
      note.textContent = '';
      showBar();
    },
    startSelecting: (word) => setSelecting(true, word),
    // Ends selecting, if it is on; the caller shows the list again.
    stopSelecting() {
      selecting = false;
      selected = new Set();
      note.textContent = '';
      showBar();
    },
    refresh: showBar,
  };
}
