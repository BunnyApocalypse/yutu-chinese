// The decks in the Decks tab: the front page with the decks that are inside
// no other, a page per deck with the decks inside it, the form to add a
// deck, and the pop-up panel ("Deck settings") to rename a deck, move it,
// give it a daily goal of its own or delete it.
//
// The tree itself is worked out by the plain-calculation code in decks.js;
// this file is the page side, and saves the results in the database. It is
// set up by wordsPanel.js, which shows the words of the deck that is open,
// reads the words and decks and hands them over through the functions below.

import { putAll, removeDecks, removeWords, randomId } from './db.js';
import { deckButtonFor } from './deckChooser.js';
import { createGrammarDeckLine } from './grammarDeckLine.js';
import { fillMixed } from './lang.js';
import { allCardIds } from './session.js';
import {
  movedDeckOrder,
  deckTree,
  deckWithInside,
  canBeInside,
  newDeckRecord,
  isInDecks,
  withDeck,
  withoutDecks,
  wordsOnlyIn,
  isReadyMadeGroup,
  DEFAULT_DECK,
} from './decks.js';
import { t } from './text.js';

const byId = (id) => document.getElementById(id);

// Fills a <select> with one entry per deck, in tree order, after the entries
// in `first` ([{ value, label }]). The choice made is kept if it is still
// among them. Each deck's entry has its whole path, and says the deck's own
// name and the deck it is inside, for the panel the list is shown as
// (deckButtonFor in deckChooser.js).
//
// The groups inside the levels of the ready-made lists are always left out:
// one HSK or TOCFL level brings a dozen of them, and a list of every one
// was far too long (a tester, 2026-10-14; the owner, 2026-10-15, on the
// chooser for adding a sentence). They stay on the Decks tab. A group that
// is the one chosen stays, so that the choice can be seen.
//
// options:
//   skip(deck): true for any other deck to leave out
//   keep:       the ID of the deck chosen, if the list does not have it yet
//               (the first time it is filled); otherwise the list's own choice
export function fillDeckSelect(select, decks, first, { skip = () => false, keep = '' } = {}) {
  const chosen = select.value;
  const leaveOut = (deck) => skip(deck) || (isReadyMadeGroup(deck.id) && deck.id !== chosen && deck.id !== keep);
  const option = (value, label, deck = null) => {
    const element = document.createElement('option');
    element.value = value;
    element.textContent = label;
    if (deck) {
      element.dataset.name = deck.name;
      if (deck.parentId) {
        element.dataset.parent = deck.parentId;
      }
    }
    return element;
  };
  select.replaceChildren(
    ...first.map(({ value, label }) => option(value, label)),
    ...deckTree(decks)
      .filter(({ deck }) => !leaveOut(deck))
      .map(({ deck, label }) => option(deck.id, label, deck)),
  );
  if ([...select.options].some((entry) => entry.value === chosen)) {
    select.value = chosen;
  }
}

// getWords, getDecks, getCards: return the word, deck and card records as
//              last read from the database
// isLearned(word): whether a word has been learned
// getOpenDeck: returns the deck whose page is open, or null on the front page
// open(deckId): opens a deck's page; null for the front page
// study(deckId, mode): shows Review ('review') or Learn ('learn') for a deck
// afterChange: called after anything was saved, to read it all afresh and
//              show it (which calls render() here)
// getSettings: returns the current settings (see settings.js)
// goBack():    called first by the top bar's way back; true if it went back
//              itself (to the word's page a deck was opened from)
// openGrammarLevel(by, level): the grammar patterns of a level (grammarPage.js)
//
// Returns { render() }.
export function createDecksPanel({ getWords, getDecks, getCards, isLearned, getOpenDeck, open, study, afterChange, getSettings, goBack, openGrammarLevel }) {
  const showGrammarLine = createGrammarDeckLine({ getOpenDeck, getSettings, openLevel: openGrammarLevel });
  const listElement = byId('deck-list');
  const pathElement = byId('deck-path');
  const addForm = byId('add-deck-form');
  const addName = byId('add-deck-name');
  const dialog = byId('deck-dialog');
  const nameInput = byId('deck-name');
  const parentSelect = byId('deck-parent');
  deckButtonFor(parentSelect, { titleKey: 'deck.insideWhich', script: () => getSettings().script });
  const goalInput = byId('deck-goal');
  const note = byId('deck-dialog-note');
  const buttons = byId('deck-buttons');
  const deleteChoice = byId('deck-delete-choice');
  const deleteKeepButton = byId('deck-delete-keep');
  const deleteWordsButton = byId('deck-delete-words');

  // The deck open in the dialog.
  let openDeck = null;

  const NO_PARENT = [{ value: '', label: t('decks.noOtherDeck') }];

  // A deck's name into an element, its Chinese marked as Chinese (lang.js).
  // A name has no script of its own, so the learner's is taken.
  const showName = (element, name) => fillMixed(element, name, getSettings().script);

  // The words in a deck or in the decks inside it.
  function wordsIn(deck) {
    const ids = deckWithInside(getDecks(), deck.id);
    return getWords().filter((word) => isInDecks(word, ids));
  }

  // How a deck stands: { text, percent }.
  //   text:    "120 words · 35 learned (29%) · 8 due"
  //   percent: how many of its words are learned, out of 100; null for a
  //            deck without words
  // "Learned" is the Learn tab's meaning of the word: the word has been
  // through its lesson or has a studied card (isLearned in session.js).
  function countsOf(deck) {
    const inDeck = wordsIn(deck);
    // A suspended card (the word's `suspended`, leeches.js) is not due.
    const suspendedOf = new Map(inDeck.map((word) => [word.id, word.suspended || []]));
    const now = Date.now();
    const due = getCards().filter(
      (card) => suspendedOf.has(card.wordId) && card.due <= now && !suspendedOf.get(card.wordId).includes(card.type),
    ).length;
    const learned = inDeck.filter(isLearned).length;
    // Rounded down, so that 100% is only said when every word is learned.
    const percent = inDeck.length > 0 ? Math.floor((100 * learned) / inDeck.length) : null;
    return {
      text:
        `${t('decks.countWords', { count: inDeck.length })} · ${t('decks.countLearned', { count: learned })}` +
        (percent === null ? '' : ` ${t('decks.countPercent', { percent })}`) +
        (due > 0 ? ` · ${t('decks.countDue', { count: due })}` : ''),
      percent,
    };
  }

  // A bar filled as far as a deck's words are learned, to go under its
  // counts. Only decoration: the counts say the same in words.
  function fillBar(bar, percent) {
    bar.hidden = percent === null;
    bar.replaceChildren();
    if (percent !== null) {
      const filled = document.createElement('span');
      filled.style.width = `${percent}%`;
      bar.append(filled);
    }
  }

  // What tapping a deck does (the owner, 2026-10-16, from a tester who
  // expected a tap to start): learn its waiting words, or once all are
  // learned review it, or for a deck without words open its page, where
  // words are added. Returns 'learn', 'review' or 'open'.
  function mainAction(deck) {
    const inDeck = wordsIn(deck);
    if (inDeck.some((word) => !isLearned(word))) {
      return 'learn';
    }
    return inDeck.length > 0 ? 'review' : 'open';
  }

  // The deck a deck is inside, or null (also if that one is not there).
  const parentOf = (deck) => getDecks().find((other) => other.id === deck.parentId) || null;

  // The line saying where you are: "Decks › Textbook › Chapter 2". Every
  // part but the last is a button that goes there. Shown inside other decks
  // only.
  function renderPath(current) {
    const above = [];
    for (let deck = current && parentOf(current); deck && !above.includes(deck); deck = parentOf(deck)) {
      above.unshift(deck);
    }
    const link = (text, deckId) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'path-part';
      showName(button, text);
      button.addEventListener('click', () => open(deckId));
      return button;
    };
    const parts = current ? [link(t('menu.decks'), null), ...above.map((deck) => link(deck.name, deck.id))] : [];
    const here = document.createElement('span');
    showName(here, current ? current.name : '');
    pathElement.replaceChildren(...parts.flatMap((part) => [part, ' › ']), ...(current ? [here] : []));
    // Only inside another deck: on a deck inside no other it would say what
    // "‹ Decks" in the top bar says (the owner, 2026-10-16).
    byId('deck-path-row').hidden = above.length === 0;
  }

  // "‹ Decks" (or the name of the deck above) in the top bar goes up one
  // level: to the deck this one is inside, or from a deck inside no other to
  // the front page. In the top bar since 2026-10-16 (a tester did not see
  // "‹ Back" beside the path).
  const backButton = byId('deck-back-button');
  backButton.addEventListener('click', () => {
    if (goBack()) {
      return;
    }
    const parent = parentOf(getOpenDeck());
    open(parent ? parent.id : null);
  });

  function render() {
    const decks = getDecks();
    const current = getOpenDeck();
    renderPath(current);
    byId('deck-head').hidden = !current;
    // An import from Anki makes decks of its own, so it is only offered on
    // the front page, in the new deck's panel (the owner, 2026-10-19).
    byId('new-deck-button').textContent = t(current ? 'decks.newDeckButton' : 'decks.newOrImport');
    byId('anki-import-row').hidden = Boolean(current);
    // (Whether the way back is in the top bar is decided in wordsPanel.js,
    // which knows whether this page is on screen.)
    if (current) {
      const parent = parentOf(current);
      // The arrow before it is drawn (index.html); only the name changes.
      showName(byId('deck-back-label'), parent ? parent.name : t('menu.decks'));
      showName(byId('deck-title'), current.name);
      const counts = countsOf(current);
      byId('deck-counts').textContent = counts.text;
      fillBar(byId('deck-progress'), counts.percent);
      showGrammarLine(); // not waited for
      // One main button: Learn while words wait, then Review, the other
      // small beside it (the owner, 2026-10-16); "+ Add to deck" (wordsPanel.js)
      // on a deck without words.
      const action = mainAction(current);
      const learning = action !== 'review';
      const learnButton = byId('deck-learn-button');
      const reviewButton = byId('deck-review-button');
      // A deck without words has "+ Add to deck" in their place.
      byId('deck-add-button').hidden = action !== 'open';
      reviewButton.hidden = action === 'open';
      learnButton.hidden = !learning || action === 'open';
      learnButton.classList.toggle('primary', learning);
      reviewButton.classList.toggle('primary', !learning);
      reviewButton.classList.toggle('link-button', learning);
      reviewButton.textContent = t(learning ? 'menu.review' : 'decks.reviewThisDeck');
    }

    // The decks right inside the one that is open; on the front page, those
    // inside no other. In the learner's own order, as the tree has them
    // (the owner, 2026-10-31; until then most recently active first).
    const shown = deckTree(decks)
      .filter(({ deck, depth }) => (current ? deck.parentId === current.id : depth === 0))
      .map(({ deck }) => deck);
    // Editing ends on another page.
    if (editing && editingIn !== (current ? current.id : null)) {
      editing = false;
    }
    const editButton = byId('edit-decks-button');
    editButton.hidden = shown.length === 0;
    editButton.textContent = t(editing ? 'decks.doneButton' : 'decks.editButton');
    editButton.setAttribute('aria-pressed', String(editing));
    const rows = shown.map((deck, index) => (editing ? editRow(deck, index, shown) : studyRow(deck)));
    listElement.replaceChildren(...rows);
    // A tip the first time, beside the first deck's › (tips.js).
    if (rows.length > 0 && !editing) {
      document.dispatchEvent(new CustomEvent('screen-shown', { detail: 'deckRows' }));
    }
    byId('deck-list-title').textContent = t(current ? 'decks.insideThisOne' : 'menu.decks');
  }

  // A deck's name, its counts, and the bar of how far it is learned, for its
  // row.
  function deckSummary(deck) {
    const span = (className, text) => {
      const element = document.createElement('span');
      element.className = className;
      element.textContent = text;
      return element;
    };
    const inside = deckWithInside(getDecks(), deck.id).size - 1;
    const counts = countsOf(deck);
    const bar = span('deck-progress', '');
    fillBar(bar, counts.percent);
    const name = span('entry-characters', '');
    showName(name, deck.name);
    return [name, span('entry-definition', counts.text + (inside > 0 ? ` · ${t('decks.inside', { count: inside })}` : '')), bar];
  }

  // A deck's row as usually listed: a tap studies it, › opens its page.
  function studyRow(deck) {
    // Each row is a button, so it can be tapped and reached by keyboard.
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'word-entry deck-entry';
    // A tap starts studying the deck (mainAction); › beside it opens its
    // page. Until 2026-10-16 a tap opened the page, with Learn and Review
    // as two buttons beside the row.
    const action = mainAction(deck);
    const TAP_SAYS = { learn: 'decks.tapToLearn', review: 'decks.tapToReview', open: 'decks.tapToAdd' };
    const tapSays = document.createElement('span');
    tapSays.className = 'deck-tap';
    tapSays.textContent = t(TAP_SAYS[action]);
    button.append(...deckSummary(deck), tapSays);
    button.dataset.action = action;
    button.addEventListener('click', () => (action === 'open' ? open(deck.id) : study(deck.id, action)));
    const openButton = document.createElement('button');
    openButton.type = 'button';
    openButton.className = 'deck-open';
    openButton.innerHTML = arrow('M9 5 L16 12 L9 19');
    openButton.setAttribute('aria-label', t('decks.openLabel', { name: deck.name }));
    openButton.title = t('decks.openTitle');
    openButton.addEventListener('click', () => open(deck.id));
    const row = document.createElement('li');
    row.className = 'deck-row';
    row.append(button, openButton);
    return row;
  }

  // Drawn, as are all the app's arrows (index.html).
  const arrow = (path) =>
    '<svg class="back-arrow" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none" ' +
    `stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="${path}" /></svg>`;

  // ---- Editing the list ----
  //
  // "Edit" beside the heading (the owner, 2026-10-31: "there should be an
  // edit mode") turns each row into the deck's name and counts, with ↑ and ↓
  // to move it among those beside it and ⚙ for its Deck settings (rename,
  // move inside another, daily goal, delete). "Done" ends it, as does going
  // to another page. `editingIn` is the page it began on (a deck's ID, or
  // null for the front page).
  let editing = false;
  let editingIn = null;

  byId('edit-decks-button').addEventListener('click', () => {
    const current = getOpenDeck();
    editing = !editing;
    editingIn = current ? current.id : null;
    render();
  });

  // Ends editing, on coming back to the Decks tab (wordsPanel.js).
  function stopEditing() {
    editing = false;
  }

  // A deck's row while editing.
  //
  // siblings: the decks listed with it, in order; index: its place there
  function editRow(deck, index, siblings) {
    const entry = document.createElement('div');
    entry.className = 'deck-entry';
    entry.append(...deckSummary(deck));
    const iconButton = (className, label, picture, disabled, onClick) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `icon-button ${className}`;
      button.innerHTML = picture;
      button.setAttribute('aria-label', label);
      button.title = label;
      button.disabled = disabled;
      button.addEventListener('click', onClick);
      return button;
    };
    const row = document.createElement('li');
    row.className = 'deck-row editing';
    row.dataset.deck = deck.id;
    row.append(
      entry,
      iconButton('deck-move-up', t('decks.moveUp', { name: deck.name }), arrow('M5 15 L12 8 L19 15'), index === 0, () =>
        move(deck, siblings, -1, 'deck-move-up'),
      ),
      iconButton(
        'deck-move-down',
        t('decks.moveDown', { name: deck.name }),
        arrow('M5 9 L12 16 L19 9'),
        index === siblings.length - 1,
        () => move(deck, siblings, 1, 'deck-move-down'),
      ),
      // The same cog as on the deck's page.
      iconButton('deck-settings', t('decks.settingsOf', { name: deck.name }), byId('deck-settings-button').innerHTML, false, () =>
        openDialog(deck),
      ),
    );
    return row;
  }

  // Moves a deck a place up (step -1) or down (1), and keeps the focus on
  // the button pressed, in its new place (or ⚙, at the top or bottom).
  async function move(deck, siblings, step, className) {
    await putAll('decks', movedDeckOrder(siblings, deck.id, step));
    await afterChange();
    const row = [...listElement.children].find((each) => each.dataset.deck === deck.id);
    const button = row?.querySelector(`.${className}`);
    (button && !button.disabled ? button : row?.querySelector('.deck-settings'))?.focus();
  }

  // ---- Adding a deck ----

  // "+ New deck" beside the heading opens a small panel for its name (the
  // owner, 2026-10-14: a box under the list would be pushed out of sight by
  // many decks). A new deck goes inside the deck whose page is open. On the
  // front page the panel also offers "Import a deck from Anki" and "Import
  // from Skritter", which close it and open the import (ankiImportForm.js,
  // skritterImportForm.js).
  const newDeckDialog = byId('new-deck-dialog');
  byId('new-deck-button').addEventListener('click', () => {
    const current = getOpenDeck();
    showName(byId('new-deck-title'), current ? t('decks.newDeckInside', { name: current.name }) : t('decks.newDeckTitle'));
    addName.value = '';
    newDeckDialog.showModal();
    addName.focus();
  });
  byId('new-deck-cancel').addEventListener('click', () => newDeckDialog.close());
  byId('anki-import-button').addEventListener('click', () => newDeckDialog.close());
  byId('skritter-import-button').addEventListener('click', () => newDeckDialog.close());
  addForm.addEventListener('submit', async (event) => {
    event.preventDefault(); // or the browser would reload the page
    const name = addName.value.trim();
    if (name === '') {
      addName.focus();
      return;
    }
    const current = getOpenDeck();
    // Emptied before saving, so that a second Enter meanwhile finds no name
    // rather than making the deck again (2026-12-26).
    addName.value = '';
    await putAll('decks', [newDeckRecord(randomId(), name, current ? current.id : null, getDecks())]);
    newDeckDialog.close();
    await afterChange();
  });

  // ---- A deck's page ----

  byId('deck-review-button').addEventListener('click', () => study(getOpenDeck().id, 'review'));
  byId('deck-learn-button').addEventListener('click', () => study(getOpenDeck().id, 'learn'));
  byId('deck-settings-button').addEventListener('click', () => openDialog(getOpenDeck()));

  // ---- Deck settings: rename, move, daily goal, delete ----

  function showDeleteChoice(shown) {
    buttons.hidden = shown;
    deleteChoice.hidden = !shown;
  }

  function openDialog(deck) {
    openDeck = deck;
    byId('deck-dialog-title').textContent = deck.name;
    byId('deck-dialog-status').textContent = countsOf(deck).text;
    nameInput.value = deck.name;
    // A deck cannot go inside itself or inside a deck that is inside it.
    fillDeckSelect(parentSelect, getDecks(), NO_PARENT, {
      skip: (other) => !canBeInside(getDecks(), deck.id, other.id),
      keep: deck.parentId,
    });
    parentSelect.value = parentOf(deck) ? deck.parentId : '';
    goalInput.value = Number.isInteger(deck.newWordsPerDay) ? deck.newWordsPerDay : '';
    note.textContent = '';
    showDeleteChoice(false);
    // showModal() opens a <dialog> on top of the page and dims the rest.
    dialog.showModal();
  }

  byId('deck-dialog-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const name = nameInput.value.trim();
    if (name === '') {
      note.textContent = t('decks.needsName');
      return;
    }
    const goal = goalInput.value.trim() === '' ? null : Number(goalInput.value);
    if (goal !== null && !(Number.isInteger(goal) && goal >= 0 && goal <= 50)) {
      note.textContent = t('decks.goalNotNumber');
      return;
    }
    // Start from the record as it is, without a goal; it gets one if given.
    const { newWordsPerDay, ...rest } = openDeck;
    const saved = { ...rest, name, parentId: parentSelect.value || null };
    if (goal !== null) {
      saved.newWordsPerDay = goal;
    }
    await putAll('decks', [saved]);
    await afterChange();
    dialog.close();
  });

  // Where the words go that deleting the open deck would leave in no deck,
  // if they are kept: the deck it is inside, or the deck the app started
  // with. null if that one is being deleted too, so there is nowhere.
  function homeAfterDelete() {
    const going = deckWithInside(getDecks(), openDeck.id);
    const parent = parentOf(openDeck);
    if (parent) {
      return parent;
    }
    return going.has(DEFAULT_DECK.id)
      ? null
      : getDecks().find((deck) => deck.id === DEFAULT_DECK.id) || DEFAULT_DECK;
  }

  // Delete asks first what is to become of the deck's words.
  byId('deck-delete-button').addEventListener('click', () => {
    const ids = deckWithInside(getDecks(), openDeck.id);
    const inDeck = wordsIn(openDeck);
    const onlyHere = wordsOnlyIn(getWords(), ids);
    const home = homeAfterDelete();
    const inside = ids.size - 1;
    const sentences = [
      inside > 0
        ? t('decks.deleteQuestionInside', { name: openDeck.name, count: inside })
        : t('decks.deleteQuestion', { name: openDeck.name }),
    ];
    if (inDeck.length === 0) {
      sentences.push(t('decks.deleteNoWords'));
    } else {
      sentences.push(t('decks.deleteHasWords', { count: inDeck.length }));
      if (onlyHere.length === 0) {
        sentences.push(t('decks.deleteAllElsewhere'));
      } else {
        sentences.push(
          onlyHere.length === inDeck.length
            ? t('decks.deleteTheyOnlyHere')
            : t('decks.deleteSomeOnlyHere', { count: onlyHere.length }),
          home ? t('decks.deleteKeepMoves', { home: home.name }) : t('decks.deleteNowhere'),
          t('decks.deleteHistoryKept'),
        );
      }
    }
    byId('deck-delete-text').textContent = sentences.join(' ');
    deleteKeepButton.textContent = t(onlyHere.length > 0 ? 'decks.deleteKeepWords' : 'decks.deleteDeck');
    deleteKeepButton.hidden = onlyHere.length > 0 && !home;
    deleteWordsButton.textContent = t('decks.deleteAndRemove', { count: onlyHere.length });
    deleteWordsButton.hidden = onlyHere.length === 0;
    showDeleteChoice(true);
  });

  byId('deck-delete-cancel').addEventListener('click', () => showDeleteChoice(false));

  // Deletes the open deck and the decks inside it.
  //
  // removeWordsToo: true to also remove the words that are in no other deck;
  //                 false to move them (see homeAfterDelete)
  async function deleteDeck(removeWordsToo) {
    const ids = deckWithInside(getDecks(), openDeck.id);
    const onlyHere = wordsOnlyIn(getWords(), ids);
    const going = new Set(removeWordsToo ? onlyHere.map((word) => word.id) : []);
    const home = homeAfterDelete();
    const parent = parentOf(openDeck);
    // The words that stay are taken out of the decks first, so that no word
    // is ever left in a deck that is not there; one left in no deck moves.
    const staying = getWords()
      .filter((word) => isInDecks(word, ids) && !going.has(word.id))
      .map((word) => withoutDecks(word, ids))
      .map((word) => (word.decks ? word : withDeck(word, home.id)));
    const decksLeft = getDecks().filter((deck) => !ids.has(deck.id));
    // The deck the app started with is made again if words move to it and it
    // is gone, or if no deck would be left at all.
    const needsDefault =
      !decksLeft.some((deck) => deck.id === DEFAULT_DECK.id) &&
      (decksLeft.length === 0 || staying.some((word) => word.decks.includes(DEFAULT_DECK.id)));
    await putAll('words', staying);
    await removeWords(
      onlyHere
        .filter((word) => going.has(word.id))
        .map((word) => ({ wordId: word.id, cardIds: allCardIds(word) })),
    );
    await removeDecks([...ids]);
    if (needsDefault) {
      await putAll('decks', [DEFAULT_DECK]);
    }
    dialog.close();
    // Its page is gone: on to the deck it was inside, or the front page.
    await open(parent ? parent.id : null);
    await afterChange();
  }

  deleteKeepButton.addEventListener('click', () => deleteDeck(false));
  deleteWordsButton.addEventListener('click', () => deleteDeck(true));

  byId('deck-dialog-close').addEventListener('click', () => dialog.close());

  return { render, stopEditing };
}
