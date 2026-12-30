// The Decks tab: the decks (decksPanel.js), and in each deck its words: add a
// word, add a list of words, look through them, change or remove them. Every
// word is in at least one deck, so words are added on a deck's page. The
// tab's other section adds the ready-made decks (HSK, TOCFL).
//
// What is typed is checked by the plain-calculation code in words.js; this
// file is the page side, and saves the results in the database.

import { getAll, putAll, getReviewsOfWord } from './db.js';
import { formatPinyin, wordId } from './wordList.js';
import {
  deckTree,
  deckWithInside,
  isInDecks,
  withDeck,
  DEFAULT_DECK,
  startingLevel,
} from './decks.js';
import { createDecksPanel, fillDeckSelect } from './decksPanel.js';
import { deckButtonFor } from './deckChooser.js';
import { createCardsPanel } from './cardsPanel.js';
import { createWordPage } from './wordPage.js';
import { createDictionaryLoader } from './dictionaryLoader.js';
import { createWordDialog } from './wordDialog.js';
import { createSentenceForm } from './addSentenceForm.js';
import { createListForm } from './addListForm.js';
import { createReadyDecks } from './readyDecks.js';
import { createAnkiImport } from './ankiImportForm.js';
import { createSkritterImport } from './skritterImportForm.js';
import { createAddWordForm } from './addWordForm.js';
import { charactersElement, mixedSpan, entryRow, whenHeld } from './wordRows.js';
import { fillMixed, langFor } from './lang.js';
import { weakCharacters, cueFor, practiceWordFor } from './weakChars.js';
import { showReading } from './readingStyle.js';
import { lapsesOf } from './leeches.js';
import {
  findLeeches,
  describeLeech,
  describeSuspended,
  leechList,
  leechPrompt,
  tamedSince,
  TAMED_AFTER_DAYS,
} from './leeches.js';

// The line above the leeches counts those tamed in this many days.
const TAMED_LINE_DAYS = 30;
// The characters missed in several words shown at first, and practiced by
// "Practice these" (the owner, 2026-12-10, draft B: two rows of three).
const WEAK_CHAR_TILES = 6;
import {
  checkWord,
  newWordRecords,
  orderForStudyingNext,
  matchesSearch,
  charactersShown,
  scriptFor,
} from './words.js';
import {
  lookUp,
  lookUpByCharacters,
  lookUpByLetters,
  proposeMeaning,
  splitIntoWords,
} from './dictionary.js';
import { isSentence } from './sentences.js';
import { isRadical } from './radicals.js';
import { differingPairs } from './otherScript.js';
import { loadOwnTips } from './ownTips.js';
import { allCardIds } from './session.js';
import { ask } from './confirm.js';
import { isPatternCard } from './grammar.js';
import { t } from './text.js';

// With thousands of words, building a row for each would make the page slow,
// so only this many are shown at a time; the search box narrows them down.
const MAX_ROWS = 200;

const byId = (id) => document.getElementById(id);

// data: the words, cards and decks (studyData.js), read from here and told
//           after this panel has saved anything (afterChange,
//           afterWordChange), which tells the rest of the app
// getSettings: returns the current settings (see settings.js). A function,
//           because the settings are only read after this panel is set up.
//
// Someone learning one script is only asked for and shown that script, and
// someone who chose mainland pronunciation only is not asked for Taiwan
// readings (see applySettings). Every word still has both scripts stored,
// since its ID is made from the traditional form. Someone learning both can
// give a word a script of its own ("Cards in"; see scriptFor in words.js).
//
// studyDeck(deckId, mode): shows Review ('review') or Learn ('learn') with
//           that deck chosen
// practiceWord(word): Free practice with that word ("Practice" on its page)
// canPractice(): whether a word's page offers that now (not in Review or Learn)
// setMode(mode, options): shows another screen (setMode in main.js);
//           returns a promise
// getMode(): the screen showing ('decks', 'words', 'practice', ...)
// repeatLesson(word): the lesson of a word already learned, again, as
//           practice ("Repeat lesson" on its page; main.js)
// formsOnPage(word): a word's forms in the other script, for its page
// practiceCharacters(characters): Review, practicing these weak characters
//           first, nothing saved (main.js; above the leeches)
// setGrammarLevels(levels): saves which levels the Grammar list is sorted by
//
// The panel serves two tabs. The Decks tab shows the decks: choosing one,
// adding to it, studying it. The Words tab shows the words: finding them,
// filtering and ordering them, and doing things to several at once.
//
// Returns { show(view), edit(word), showWord(word) }; call show() whenever
// one of the two tabs is opened ('decks' or 'words') or a setting has
// changed (without a view: the one that was showing).
export function createWordsPanel(data, history, getSettings, studyDeck, practiceWord, canPractice, setMode, getMode, repeatLesson, formsOnPage, practiceCharacters, setGrammarLevels, learnPattern) {


  const countElement = byId('word-count');
  const searchInput = byId('word-search');
  const dictionaryPart = byId('dictionary-part');
  const dictionaryList = byId('dictionary-list');
  const dictionaryNote = byId('dictionary-note');
  const dictionaryMore = byId('dictionary-more');
  const filterSelect = byId('word-filter');
  const sortSelect = byId('word-sort');
  const listElement = byId('word-list');
  const listNote = byId('word-list-note');


  // Which of the two tabs is showing: 'decks' or 'words'.
  let view = 'decks';
  // The deck whose words the Words tab lists; '' for all of them.
  let listDeckId = '';

  // The words, cards and decks are read from `data` (studyData.js), the one
  // copy the whole app holds.
  // The reviews, asked for only once the leeches are listed (see
  // renderList); null until then, and again after anything changes.
  let reviews = null;
  // The promise for them, while waited for, if any (renderList).
  let readingReviews = null;
  // The leeches in the list as it is shown, for the two export buttons.
  let shownLeeches = [];
  // The words in the list as it is shown (all of them, not only the rows
  // that fit), for "Select all listed".
  let listedWords = [];
  // The ID of the deck whose page is open; null on the front page, and
  // undefined until the tab is first shown (see show()).
  let openDeckId;
  // The IDs of the words that have been learned; null until asked for
  // again after a change (isStudied).
  let studiedWordIds = null;

  // The dictionary and the ready-made lists, fetched once (dictionaryLoader.js).
  // When the dictionary or the usual readings arrive, the add form's
  // suggestions are shown afresh.
  const dictionaryLoader = createDictionaryLoader(() => addWordForm.showSuggestions());
  const loadDictionary = dictionaryLoader.load;
  const loadUsualReadings = dictionaryLoader.loadUsualReadings;
  const likeliestEntry = dictionaryLoader.likeliestEntry;
  const getDictionary = dictionaryLoader.get;

  // Whether a word has been learned: once it has been through the Learn
  // tab, or has a card (see isLearned in session.js).
  function isStudied(id) {
    if (!studiedWordIds) {
      studiedWordIds = new Set([
        ...data.cardList().map((card) => card.wordId),
        ...data.words().filter((word) => word.learnedAt !== undefined).map((word) => word.id),
      ]);
    }
    return studiedWordIds.has(id);
  }

  // The deck whose page is open, or null on the front page (also if the
  // deck has since been deleted).
  function openDeck() {
    return data.decks().find((deck) => deck.id === openDeckId) || null;
  }

  // The deck whose words are listed: on the Words tab the one chosen there
  // (null for all words); on the Decks tab, where the list is out of view,
  // the deck whose page is open.
  function listDeck() {
    return view === 'words' ? data.decks().find((deck) => deck.id === listDeckId) || null : openDeck();
  }

  // Shows the parts that belong to the tab that is open.
  const listDeckSelect = byId('words-deck-select');
  deckButtonFor(listDeckSelect, { titleKey: 'decks.deckWhoseWordsAre', script: () => getSettings().script });
  function showView() {
    const onWords = view === 'words';
    byId('decks-part').classList.toggle('view-hidden', onWords);
    // A deck's page lists its words under it (the owner, 2026-10-14: it felt
    // strange to open a deck and not see them); the front page does not.
    byId('words-part').classList.toggle('view-hidden', !onWords && !openDeckId);
    // The deck chooser belongs to the Words tab.
    byId('words-tab-tools').classList.toggle('view-hidden', !onWords);
    // "My decks" and "Ready-made decks" belong to the Decks tab.
    byId('my-decks-button').parentElement.classList.toggle('view-hidden', onWords);
    if (onWords) {
      byId('my-decks-section').hidden = false;
      byId('ready-decks-section').hidden = true;
    } else {
      // Back on the section that was showing.
      const readyMade = byId('ready-decks-button').classList.contains('selected');
      byId('my-decks-section').hidden = readyMade;
      byId('ready-decks-section').hidden = !readyMade;
    }
    fillDeckSelect(listDeckSelect, data.decks(), [{ value: '', label: t('words.allDecks') }], { keep: listDeckId });
    listDeckSelect.value = data.decks().some((deck) => deck.id === listDeckId) ? listDeckId : '';
  }
  listDeckSelect.addEventListener('change', () => {
    listDeckId = listDeckSelect.value;
    cardsPanel.stopSelecting(); // another list
    renderList();
  });

  // A deck's page opened from a deck's box on a word's page: where that
  // page was, so that the top bar's "‹ Back" brings it back, as "Practice"
  // does (the owner, 2026-10-18: going up to Decks lost the place).
  // { mode, deckId, scrollY, word }; null once anything else is opened.
  let cameFromWord = null;

  // Opens a deck's page, or the front page (null), at its top.
  function openDeckPage(deckId) {
    cameFromWord = null;
    openDeckId = deckId;
    // Selecting belongs to the list it was started on: left behind with it
    // (the owner, 2026-10-18: back on the deck later, it was still on).
    cardsPanel.stopSelecting();
    searchInput.value = '';
    listForm.forget();
    addWordForm.clearNote();
    renderDecks();
    renderList();
    showView();
    byId('words-panel').scrollIntoView();
  }

  // The decks themselves (decksPanel.js). It saves its own changes and then
  // calls afterChange, like everything else here.
  const decksPanel = createDecksPanel({
    getWords: () => data.words(),
    getDecks: () => data.decks(),
    getCards: () => data.cardList(),
    isLearned: (word) => isStudied(word.id),
    getOpenDeck: openDeck,
    openGrammarLevel: (by, level) => wordPage.grammar.openLevel(by, level),
    open: openDeckPage,
    study: studyDeck,
    afterChange: () => afterChange(),
    getSettings,
    goBack: () => {
      if (!cameFromWord) {
        return false;
      }
      goBackToWord(cameFromWord);
      return true;
    },
  });

  // Back from a deck's page to the word's page it was opened from: the
  // screen, the deck page or list and the scroll as they were.
  async function goBackToWord(from) {
    cameFromWord = null;
    await setMode(from.mode, { keepPlace: true });
    if (from.mode === 'decks' || from.mode === 'words') {
      openDeckId = from.deckId;
      renderDecks();
      showView();
      renderList();
      window.scrollTo(0, from.scrollY);
    }
    wordPage.open(data.words().find((entry) => entry.id === from.word.id) || from.word);
  }

  // Managing cards (cardsPanel.js): the "Cards" fold-out of a word's panel
  // and the bar for several words at once.
  const cardsPanel = createCardsPanel({
    getWords: () => data.words(),
    getCards: () => data.cardList(),
    getDecks: () => data.decks(),
    getSettings,
    // Only the word's own: there can be very many reviews (db.js).
    getReviewsOf: (word) => getReviewsOfWord(word.id),
    scriptOf: (word) => scriptFor(word, getSettings()),
    getListed: () => listedWords,
    getListDeck: () => listDeck(),
    showList: () => renderList(),
    afterChange: () => afterChange(),
    // The word open in the pop-up panel was changed from the fold-out.
    onWordChanged: (word) => wordDialog.wordChanged(word),
    // Not in Review or Learn: the card on screen would not hear of it.
    canAct: () => canPractice(),
  });

  // A word's pop-up panel, and its cards on its page (wordDialog.js).
  const wordDialog = createWordDialog({
    words: () => data.words(),
    decks: () => data.decks(),
    isLearned: (id) => isStudied(id),
    getSettings,
    asksFor: () => asksFor(),
    charactersOf: (word) => charactersOf(word),
    afterChange: () => afterChange(),
    afterWordChange: (word, oldId) => afterWordChange(word, oldId),
    cardsPanel: () => cardsPanel,
    applySettings: () => applySettings(),
  });

  // The page of a word (wordPage.js): what a tap on a word in the list
  // opens. Its Edit button leads to the pop-up panel for changing the word.
  const wordPage = createWordPage({
    getWords: () => data.words(),
    getDecks: () => data.decks(),
    getSettings,
    lookUp: async (text) => {
      await loadDictionary();
      const dictionary = getDictionary();
      return dictionary ? lookUp(dictionary, text) : [];
    },
    // For the words in a learning note, which can be tapped: the note split
    // into words, and a word's usual entry (there is no sentence to tell
    // which of its readings is meant).
    splitWords: async (text) => {
      await loadDictionary();
      const dictionary = getDictionary();
      return dictionary ? splitIntoWords(dictionary, text) : [{ text, word: false }];
    },
    likeliestEntry: async (text) => {
      await loadDictionary();
      await loadUsualReadings();
      const dictionary = getDictionary();
      return dictionary ? likeliestEntry(lookUp(dictionary, text), text) : null;
    },
    edit: (word) => wordDialog.open(data.words().find((entry) => entry.id === word.id) || word),
    remove: (word) => wordDialog.remove(data.words().find((entry) => entry.id === word.id) || word),
    // Your own way to remember the word was saved (ownTips.js): held as
    // saved, as Review's answers are (studyData.js).
    ownTipSaved: (word) => data.keep({ words: [word] }),
    // Shown as added once it is saved, while the rest of the app reads it
    // afresh behind the page (2026-11-06: waiting for that took seconds on a
    // tablet).
    addSentence: async (sentence, deckId) => {
      const { result, word } = await sentenceForm.saveSentence(sentence, deckId);
      return { result, word };
    },
    setGrammarLevels,
    learnPattern,
    getCards: () => data.cards(),
    addEntry: (entry, deckId) => addEntry(entry, deckId),
    learnNow: (id, deckId) => learnNow(id, deckId),
    isLearned: (word) => isStudied(word.id),
    // Read afresh first: a page can lead on to another of your words.
    showCards: async (word) => {
      cardsPanel.clear();
      showForms(word); // not waited for: the cards come at once
      await data.settled();
      return wordDialog.showCardsOnPage(data.words().find((entry) => entry.id === word.id) || word);
    },
    // The HSK 3.0 and TOCFL lists, for the words a character is used in:
    // read with the dictionary (loadUsualReadings), so kept by then. A list
    // that can't be had (offline before it was ever saved) is [].
    readyLists: async () => {
      await loadDictionary();
      await loadUsualReadings();
      const [hsk, tocfl] = await Promise.all(
        ['hsk-2025', 'tocfl'].map((listId) => dictionaryLoader.readyEntries(listId).catch(() => [])),
      );
      return { 'hsk-2025': hsk, tocfl };
    },
    // "Practice" on a word's page: Free practice with that word (main.js).
    practice: (word) => practiceWord(word),
    repeatLesson: (word) => repeatLesson(word),
    // Learn opened on the deck listed if the word is in it (or in a deck
    // inside it), else the first deck the word is in.
    learnWordNow: (word) => {
      const deck = listDeck();
      const inList = deck && isInDecks(word, deckWithInside(data.decks(), deck.id));
      return learnNow(word.id, inList ? deck.id : (word.decks || [])[0] || '');
    },
    canPractice,
    // A tap on a deck's box on a word's page: that deck's page, with the
    // way back going to the word's page (cameFromWord).
    showDeck: async (deckId, word) => {
      const from = { mode: getMode(), deckId: openDeckId, scrollY: window.scrollY, word };
      await setMode('decks');
      openDeckPage(deckId);
      cameFromWord = from;
      renderDecks();
    },
    // The deck a sentence or word added from a page goes into unless another
    // is chosen: the one listed (the deck chosen on the Words tab, or the
    // one whose page is open on the Decks tab), else the deck the app
    // starts with, else the first there is.
    defaultDeckId: () =>
      (listDeck() || data.decks().find((deck) => deck.id === DEFAULT_DECK.id) || deckTree(data.decks())[0]?.deck || {}).id,
  });

  // Adding a list of words, and the ready-made decks (addListForm.js,
  // readyDecks.js).
  const listForm = createListForm(
    { words: () => data.words(), getSettings, openDeck: () => openDeck(), afterChange: () => afterChange() },
    dictionaryLoader,
  );
  const readyDecks = createReadyDecks({ words: () => data.words(), getSettings, afterChange: () => afterChange() }, dictionaryLoader);
  // Importing from Anki and Skritter (ankiImportForm.js,
  // skritterImportForm.js), under the decks.
  const importShared = { words: () => data.words(), decks: () => data.decks(), cards: () => data.cardList(), getSettings, afterChange: () => afterChange() };
  createAnkiImport(importShared, dictionaryLoader);
  createSkritterImport(importShared, dictionaryLoader);

  // Adding one word (addWordForm.js).
  const addWordForm = createAddWordForm(
    {
      words: () => data.words(),
      isLearned: (id) => isStudied(id),
      getSettings,
      asksFor: () => asksFor(),
      charactersOf: (word) => charactersOf(word),
      openDeck: () => openDeck(),
      afterChange: () => afterChange(),
      applySettings: () => applySettings(),
      learnNow: (id, deckId) => learnNow(id, deckId),
      closeAdding: () => addDialog.close(),
    },
    dictionaryLoader,
  );

  // Adding a sentence (addSentenceForm.js).
  const sentenceForm = createSentenceForm({
    words: () => data.words(),
    getSettings,
    openDeck: () => openDeck(),
    afterChange: () => afterChange(),
  });


  // Shows the decks, and the forms for adding words if a deck's page is open.
  function renderDecks() {
    decksPanel.render();
    // The way back from a deck's page takes the place of the screen's name in
    // the top bar, only while that page is on screen: not on the Words tab,
    // which shares this code, nor under Ready-made decks, nor once another
    // screen is shown (this runs after changes made from anywhere, and once
    // put "‹ Decks" over Learn's top line).
    const onDeckPage =
      Boolean(openDeck()) &&
      view === 'decks' &&
      !byId('words-panel').hidden &&
      !byId('ready-decks-button').classList.contains('selected');
    byId('deck-back-button').hidden = !onDeckPage;
    // Opened from a word's page, the way back goes there (cameFromWord).
    if (cameFromWord) {
      fillMixed(byId('deck-back-label'), t('place.back'), getSettings().script);
    }
    // Only while Decks or Words is on screen: this also runs after changes
    // made from Review, whose top bar may have its own way back in the
    // name's place (main.js).
    if (!byId('words-panel').hidden) {
      byId('place-title').hidden = onDeckPage;
    }
    byId('deck-adding').hidden = !openDeck();
    // (A deck without words has it as its main button already.) Only on the
    // Decks tab: the Words tab shares the word list, but the adding panel
    // sits inside the Decks part and adds to the Decks tab's open deck, so
    // there a tap opened nothing to be seen.
    const deck = openDeck();
    byId('add-to-deck-button').hidden =
      view !== 'decks' ||
      !deck ||
      !data.words().some((word) => isInDecks(word, deckWithInside(data.decks(), deck.id)));
    byId('word-list-title').textContent = t(listDeck() ? 'words.inThisDeck' : 'decks.wordListTitle');
  }

  // ---- Adding to the deck whose page is open ----
  //
  // One panel, opened by "+ Add to deck" beside the deck's words (or in the
  // main button's place on a deck without words), with the three ways of
  // adding: a word, a list, a sentence (the owner, 2026-10-16: until then
  // three fold-outs on the deck's page, unlike "+ New deck" beside them).
  // Three tabs at its top, "One word" open to begin with: the most common
  // case is ready at once (the owner chose this over a first screen of three
  // choices, from screenshots of both).
  const addDialog = byId('add-dialog');
  const addForms = [...addDialog.querySelectorAll('.add-form')];
  const addTabs = [...addDialog.querySelectorAll('#add-choices button')];

  // Shows the form with this ID.
  function showAddForm(id) {
    for (const form of addForms) {
      form.hidden = form.id !== id;
    }
    for (const tab of addTabs) {
      tab.setAttribute('aria-current', String(tab.dataset.add === id));
    }
    addDialog.scrollTop = 0;
  }
  for (const tab of addTabs) {
    tab.addEventListener('click', () => showAddForm(tab.dataset.add));
  }
  // Under "A sentence": many at once, in the list tab (the owner, 2026-11-22).
  byId('sentence-list-button').addEventListener('click', () => showAddForm('add-list-fold'));

  function openAdding() {
    fillMixed(byId('add-to-deck-name'), openDeck().name, getSettings().script);
    addWordForm.clearNote();
    showAddForm('add-word-fold');
    addDialog.showModal();
    // Focus on "One word", not on Done at the top (run-through pass 7). Not
    // on the word box: on a phone or tablet that would bring the keyboard up.
    addTabs[0].focus();
  }
  byId('add-to-deck-button').addEventListener('click', openAdding);
  byId('deck-add-button').addEventListener('click', openAdding);
  byId('add-close').addEventListener('click', () => addDialog.close());

  // ---- The tab's two sections ----

  function showSection(readyMade) {
    byId('my-decks-button').classList.toggle('selected', !readyMade);
    byId('ready-decks-button').classList.toggle('selected', readyMade);
    byId('my-decks-section').hidden = readyMade;
    byId('ready-decks-section').hidden = !readyMade;
    if (readyMade) {
      readyDecks.show();
      // A tip the first time (tips.js).
      document.dispatchEvent(new CustomEvent('screen-shown', { detail: 'ready' }));
    }
    // The top bar: the way back from a deck's page only under My decks.
    renderDecks();
  }
  // "My decks" tapped while a deck's page is open goes back to the front
  // page: it is what the button says.
  byId('my-decks-button').addEventListener('click', () => {
    if (!byId('my-decks-section').hidden && openDeck()) {
      openDeckPage(null);
    }
    showSection(false);
  });
  byId('ready-decks-button').addEventListener('click', () => showSection(true));

  // Reads everything afresh (studyData.js), which shows it here and tells
  // the rest of the app. One change at a time: a sentence added from a
  // word's page is shown as added before this is done (addSentence below),
  // so another change can come meanwhile.
  function afterChange() {
    return data.reload();
  }

  // The same after one word was saved in its pop-up panel (wordDialog.js):
  // only that word and its cards are read again, under its old ID too if
  // that changed. Reading everything took about 1.6 s of the 1.8 s a Save
  // took at tablet speed with the owner's 9,400 cards (2026-11-10).
  function afterWordChange(word, oldId = word.id) {
    return data.reloadWord(word, oldId);
  }

  // Words, cards or decks changed, here or elsewhere (a grade in Review, a
  // sync): what is worked out from them is worked out again when next asked
  // for, and the lists are drawn again.
  data.onChange((notice) => {
    studiedWordIds = null;
    // The leeches' list asks for the reviews again: a grade added one, a word
    // renamed filed its reviews under its new ID.
    reviews = null;
    // What Review and Learn save is drawn when the tab is next opened.
    if (notice.kept) {
      return;
    }
    // The lists only while their screen is shown (a word's page over it
    // counts): from elsewhere, such as About in Review, they are drawn
    // when the tab is next opened (show). Drawing them behind another
    // screen took about a third of a second on a tablet (2026-11-06).
    if (!byId('words-panel').hidden) {
      renderDecks();
      renderList();
    }
    // The bar's deck chooser, for a deck added or renamed meanwhile.
    cardsPanel.refresh();
  });

  // The word's characters in the script being learned: "學習" or, with both
  // scripts, "學習 · 学习".
  function charactersOf(word) {
    return charactersShown(word, getSettings());
  }

  // Which of the two scripts and of the Taiwan readings are asked for.
  function asksFor() {
    const { script, bothScripts, pronunciation } = getSettings();
    return {
      traditional: bothScripts || script === 'traditional',
      simplified: bothScripts || script === 'simplified',
      taiwan: pronunciation !== 'mainlandOnly',
    };
  }

  // Fits the forms and their wording to the settings.
  // The boxes for a word's readings are named by region, and with Taiwan's
  // pronunciation chosen its box comes first (the owner, 2026-10-14: the two
  // standards are to be treated alike). With Mainland China only, the one
  // box is simply the pinyin.
  function showReadingBoxes(taiwanAsked) {
    const taiwanFirst = getSettings().pronunciation === 'taiwan';
    const pinyinLabel = t(taiwanAsked ? 'words.mainlandReading' : 'words.pinyin');
    addWordForm.placeReadingBoxes(taiwanFirst, pinyinLabel);
    wordDialog.placeReadingBoxes(taiwanFirst, pinyinLabel);
  }

  function applySettings() {
    const asks = asksFor();
    const both = asks.traditional && asks.simplified;
    showReadingBoxes(asks.taiwan);
    addWordForm.applySettings(asks, both);
    wordDialog.applySettings(asks, both);
    sentenceForm.applySettings(both);
    listForm.applySettings(asks, both);
    showOtherScriptChoice();
  }

  // ---- The words read in the other script ----

  // On a word's page, above its cards, the fold-out "简体字 form" (or
  // 繁體字): its forms in the other script as Learn taught them, what
  // changed and where else (formsForPage in main.js; the owner,
  // 2026-11-09, chose the word's page and above Cards). Folded, except when
  // the page is opened from a card in that script or from "Studied
  // simplified forms", where it is what was wanted (formsOpenNext).
  const formsPart = byId('word-page-forms');
  const formsSummary = byId('word-page-forms-summary');
  const formsBody = byId('word-page-forms-body');
  let formsOpenNext = false;
  // The word the fold-out is being filled for, so that an answer for a word
  // left already is not shown.
  let formsFor = null;

  async function showForms(word) {
    const open = formsOpenNext;
    formsOpenNext = false;
    formsFor = word.id;
    formsPart.hidden = true;
    formsBody.replaceChildren();
    const shown = await formsOnPage(word);
    if (formsFor !== word.id || !shown?.parts) {
      return;
    }
    fillMixed(formsSummary, t(shown.script === 'simplified' ? 'page.formsSimplified' : 'page.formsTraditional'), shown.script);
    formsBody.replaceChildren(...shown.parts);
    formsPart.open = open;
    formsPart.hidden = false;
  }

  // "Studied simplified forms" (or traditional) in the Show list:
  // the words whose forms in the other script were learned (Learn, on
  // "简体字 forms"; otherScript.js), so their cards there can be found.
  // The option shows only with "Also read simplified" on; switched off
  // while chosen, the list goes back to all words.

  // The script the cards are not in, for the deck as a whole (Settings).
  function otherScriptName() {
    return getSettings().script === 'traditional' ? 'simplified' : 'traditional';
  }

  function showOtherScriptChoice() {
    const option = filterSelect.querySelector('option[value="otherScript"]');
    const on = getSettings().otherScript !== 'off';
    option.hidden = !on;
    option.textContent = t(otherScriptName() === 'simplified' ? 'words.studiedSimplified' : 'words.studiedTraditional');
    if (!on && filterSelect.value === 'otherScript') {
      filterSelect.value = '';
    }
  }

  // True for a word with cards in the other script (as otherCardsOf in
  // cardCatalog.js decides, without the setting and the kinds of card).
  function readsOtherScript(word) {
    return (
      word.formsLearnedAt !== undefined &&
      differingPairs(word).length > 0 &&
      !isSentence(word) &&
      !isRadical(word)
    );
  }

  // ---- The characters missed in several words, above the leeches ----
  //
  // Each character a tile, "7/12 · 3 words"; a tap practices it, "Practice
  // these 6" the first six, in Review's practice round (main.js), nothing
  // saved. Worked out from all the words and reviews (weakChars.js), once
  // for each reading of the reviews.
  const weakBox = byId('weak-chars');
  const weakTiles = byId('weak-chars-tiles');
  const weakPracticeButton = byId('weak-chars-practice');
  const weakAllButton = byId('weak-chars-all');
  // { reviews, known, list }: the list worked out for those reviews and
  // known characters.
  let weakWorkedOut = null;
  // Whether every weak character is shown, not only the first six.
  let allWeakShown = false;

  function weakChars() {
    const known = (getSettings().knownChars || []).join('');
    if (weakWorkedOut?.reviews !== reviews || weakWorkedOut.known !== known) {
      weakWorkedOut = { reviews, known, list: weakCharacters(reviews, data.words(), new Set(known)) };
    }
    return weakWorkedOut.list;
  }

  function showWeakChars(wanted) {
    const weak = wanted ? weakChars() : [];
    weakBox.hidden = weak.length === 0;
    if (weakBox.hidden) {
      return;
    }
    const shown = allWeakShown ? weak : weak.slice(0, WEAK_CHAR_TILES);
    byId('weak-chars-note').textContent = t('words.weakCharsNote', { count: weak.length });
    weakTiles.replaceChildren(
      ...shown.map((char) => {
        const tile = document.createElement('button');
        tile.type = 'button';
        tile.className = 'weak-char';
        const big = document.createElement('span');
        big.className = 'weak-char-big';
        big.lang = langFor(char.script);
        big.textContent = char.char;
        const count = document.createElement('span');
        count.className = 'weak-char-count';
        count.textContent = t('words.weakCharTile', { missed: char.missed, of: char.of, words: char.words.length });
        tile.append(big, count);
        tile.addEventListener('click', () => practiceWeak([char]));
        return tile;
      }),
    );
    const first = Math.min(WEAK_CHAR_TILES, weak.length);
    weakPracticeButton.textContent = t(allWeakShown && weak.length > first ? 'words.weakCharsPracticeFirst' : 'words.weakCharsPractice', { count: first });
    weakAllButton.hidden = weak.length <= WEAK_CHAR_TILES;
    weakAllButton.textContent = allWeakShown ? t('words.weakCharsShowFewer') : t('words.weakCharsShowAll', { count: weak.length });
  }

  weakPracticeButton.addEventListener('click', () => practiceWeak(weakChars().slice(0, WEAK_CHAR_TILES)));
  weakAllButton.addEventListener('click', () => {
    allWeakShown = !allWeakShown;
    showWeakChars(true);
  });

  // Practices the characters given (from weakCharacters) as writing cards:
  // each as the learner's own word for it, or one made from the dictionary
  // (practiceWordFor), with its words as the cue ("什～ · 怎～"). A
  // character the dictionary lacks is left out.
  async function practiceWeak(chars) {
    await loadDictionary();
    const dictionary = getDictionary();
    const words = data.words();
    const settings = getSettings();
    const characters = chars
      .map((char) => {
        const word = practiceWordFor(char, words, dictionary ? lookUp(dictionary, char.char) : [], settings);
        return word && { word, type: 'writing', card: null, cue: cueFor(char, words) };
      })
      .filter(Boolean);
    if (characters.length > 0) {
      await practiceCharacters(characters);
    }
  }

  // ---- The list of words ----

  // The Words tab with no words at all: nothing to filter, so only the
  // search, which finds words in the dictionary, and three ways to start
  // (the owner, 2026-12-30). While something is searched, the dictionary's
  // words take the buttons' place. Returns whether there are none.
  function showNoWords() {
    const none = view === 'words' && data.words().length === 0;
    if (none) {
      // The last word may have been removed with these in use, and their
      // controls are now out of sight.
      filterSelect.value = '';
      cardsPanel.stopSelecting();
    }
    byId('words-part').classList.toggle('no-words', none);
    searchInput.placeholder = t(none ? 'words.searchDictionary' : 'decks.searchCharactersPinyinOr');
    searchInput.setAttribute('aria-label', t(none ? 'words.searchDictionary' : 'decks.searchWords'));
    byId('words-empty').hidden = !none || searchInput.value.trim() !== '';
    if (none) {
      byId('words-start-level-button').textContent = t('review.startWith', { name: startingLevel(getSettings()).name });
    }
    return none;
  }

  function renderList() {
    const noWords = showNoWords();
    // On a deck's page: its words and those of the decks inside it. On the
    // front page: all words.
    const deck = listDeck();
    byId('word-list-title').textContent = t(deck ? 'words.inThisDeck' : 'decks.wordListTitle');
    const inside = deck ? deckWithInside(data.decks(), deck.id) : null;
    const listed = inside ? data.words().filter((word) => isInDecks(word, inside)) : data.words();
    const searched = listed.filter((word) => matchesSearch(word, searchInput.value));
    countElement.textContent = listed.length;
    const nameOf = new Map(data.decks().map((entry) => [entry.id, entry.name]));

    // With "Leeches" chosen, only the words with a card that keeps being
    // forgotten are listed, the most forgotten first, each with what is
    // forgotten about it.
    const onlyLeeches = filterSelect.value === 'leeches';
    // Waiting for the reviews: the leeches can't be listed yet.
    const leechesWaiting = onlyLeeches && reviews === null;
    if (leechesWaiting && !readingReviews) {
      // The reviews say which leeches are tamed and which character of a
      // word is missed. They are held in memory (reviewHistory.js), but just
      // after the app starts may still be being read (seconds on a tablet);
      // the list is shown once they are here. Listing every card with enough
      // lapses meanwhile, then only those not tamed, made the list jump.
      readingReviews = history.list().then((all) => {
        reviews = all;
        readingReviews = null;
        renderList();
      });
    }
    const { leechLapses, knownChars } = getSettings();
    shownLeeches = onlyLeeches && !leechesWaiting
      ? findLeeches(searched, data.cardList(), reviews, leechLapses, searched, new Set(knownChars || []))
      : [];
    const leechesOf = new Map();
    for (const leech of shownLeeches) {
      leechesOf.set(leech.word.id, [...(leechesOf.get(leech.word.id) || []), leech]);
    }
    const onlySuspended = filterSelect.value === 'suspended';
    const onlyOtherScript = filterSelect.value === 'otherScript';
    const filtered = onlyLeeches
      ? [...new Set(shownLeeches.map((leech) => leech.word))]
      : onlySuspended
        ? searched.filter((word) => describeSuspended(word) !== '')
        : onlyOtherScript
          ? searched.filter(readsOtherScript)
          : searched;
    // The order: as the words are learned, by which has a card due soonest
    // (words with no card studied last), or by which was forgotten most.
    const cardsOf = new Map();
    for (const card of sortSelect.value === '' ? [] : data.cardList()) {
      cardsOf.set(card.wordId, [...(cardsOf.get(card.wordId) || []), card]);
    }
    const nextDue = (word) => Math.min(Infinity, ...(cardsOf.get(word.id) || []).map((card) => card.due));
    const mostLapses = (word) => Math.max(0, ...(cardsOf.get(word.id) || []).map(lapsesOf));
    const matching =
      sortSelect.value === 'due'
        ? [...filtered].sort((a, b) => nextDue(a) - nextDue(b) || a.order - b.order)
        : sortSelect.value === 'lapses'
          ? [...filtered].sort((a, b) => mostLapses(b) - mostLapses(a) || a.order - b.order)
          : filtered;
    listedWords = matching;
    byId('leech-export').hidden = shownLeeches.length === 0;
    // Above the leeches: how many of these words' leeches were tamed in the
    // last 30 days, and what taming is (the owner, 2026-12-01). Only good
    // news: with none tamed, only what taming is.
    const tamedLine = byId('leech-tamed-line');
    tamedLine.hidden = !onlyLeeches || leechesWaiting;
    if (!tamedLine.hidden) {
      const ids = new Set(searched.map((word) => word.id));
      const since = Date.now() - TAMED_LINE_DAYS * 24 * 60 * 60 * 1000;
      const tamed = tamedSince(data.cardList().filter((card) => ids.has(card.wordId)), reviews, leechLapses, since);
      tamedLine.textContent =
        (tamed > 0 ? `${t('words.tamedRecently', { count: tamed, days: TAMED_LINE_DAYS })} ` : '') +
        t('words.tamedMeans', { days: TAMED_AFTER_DAYS });
    }
    showWeakChars(onlyLeeches && !leechesWaiting && searchInput.value.trim() === '');
    listNote.textContent = noWords
      ? ''
      : leechesWaiting
      ? t('main.loading')
      : matching.length > MAX_ROWS
        ? t('words.showingFirst', { shown: MAX_ROWS, count: matching.length })
        : matching.length > 0
          ? ''
          : onlyLeeches
            ? t('words.noLeeches', { count: leechLapses })
            : onlySuspended
              ? t('words.noSuspended')
              : onlyOtherScript
                ? t(otherScriptName() === 'simplified' ? 'words.noneReadSimplified' : 'words.noneReadTraditional')
                : dictionaryWanted()
                ? t('words.noneOfYoursMatch')
                : t('words.noneMatch');

    const rows = matching.slice(0, MAX_ROWS).map((word) => {
      const span = (className, text) => {
        const element = document.createElement('span');
        element.className = className;
        element.textContent = text;
        return element;
      };
      // Each row is a button, so it can be tapped and reached by keyboard.
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'word-entry';
      // Listing the words read in the other script, each shows both forms,
      // also with one script set in Settings.
      const rowSettings = onlyOtherScript ? { ...getSettings(), bothScripts: true } : getSettings();
      const script = scriptFor(word, getSettings());
      if (isSentence(word)) {
        // A sentence one line under another, in the script studied only
        // (style.css, button.word-entry.sentence): in a word's row it was
        // squeezed into a narrow column (the owner's screenshot, 2026-11-22).
        button.classList.add('sentence');
        button.append(
          mixedSpan('entry-characters', word[script], script),
          ...(word.pinyin ? [mixedSpan('entry-pinyin', word.pinyin, script)] : []),
          mixedSpan('entry-definition', word.definition, script),
        );
      } else {
        button.append(
          charactersElement(word, rowSettings),
          mixedSpan('entry-pinyin', showReading(word.pinyin, Array.from(word.traditional)), script),
          mixedSpan('entry-definition', word.definition, script),
        );
      }
      // A word that is in a deck inside this one is marked with that deck.
      const where =
        deck && !word.decks.includes(deck.id)
          ? t('words.inDeck', { deck: nameOf.get(word.decks.find((id) => inside.has(id))) })
          : '';
      const waiting = isStudied(word.id) ? '' : t('words.waiting');
      // A sentence or a radical says so: a sentence beginning with a word in
      // the list read as that word added twice (tester 2, 2026-10-17; the
      // owner, 2026-10-18).
      const kind = isPatternCard(word) ? t('words.grammar') : isSentence(word) ? t('words.sentence') : isRadical(word) ? t('words.radical') : '';
      if (kind || where || waiting) {
        button.append(span('entry-new', [kind, where, waiting].filter(Boolean).join(' · ')));
      }
      for (const leech of leechesOf.get(word.id) || []) {
        button.append(span('entry-leech', describeLeech(leech)));
      }
      // Outside the list of leeches, a word's suspended cards are named.
      if (!onlyLeeches && describeSuspended(word) !== '') {
        button.append(span('entry-leech', describeSuspended(word)));
      }
      // While words are being selected, a tap picks the word instead of
      // opening its panel.
      button.classList.toggle('selected', cardsPanel.selecting() && cardsPanel.isSelected(word));
      // Holding a row starts selecting, with that word (tester 2's R3; the
      // owner, 2026-10-18); while selecting, it picks the word as a tap does.
      // Before the tap's listener, which it can stop.
      whenHeld(button, () => {
        if (cardsPanel.selecting()) {
          cardsPanel.toggle(word);
          button.classList.toggle('selected', cardsPanel.isSelected(word));
        } else {
          cardsPanel.startSelecting(word);
        }
      });
      button.addEventListener('click', () => {
        if (cardsPanel.selecting()) {
          cardsPanel.toggle(word);
          button.classList.toggle('selected', cardsPanel.isSelected(word));
        } else {
          formsOpenNext = onlyOtherScript;
          wordPage.open(word);
        }
      });
      const row = document.createElement('li');
      row.append(button);
      return row;
    });
    listElement.replaceChildren(...rows);
    searchDictionary();
  }

  searchInput.addEventListener('input', renderList);
  filterSelect.addEventListener('change', renderList);
  sortSelect.addEventListener('change', renderList);

  // ---- The dictionary under your words (Words tab) ----

  // While something is searched on the Words tab, the dictionary's words
  // that are not among yours are listed under them, by characters, pinyin
  // or English meaning, unless "Dictionary results" is switched off (the owner,
  // 2026-10-15: they kept going there to look up a word to add). A tap opens
  // the word's page, where it can be added to a deck.
  //
  // The dictionary is searched once typing pauses: going through every
  // English meaning takes 20 to 50 ms on the PC, and several times that on
  // an old phone, which would make each letter typed stick.
  const DICTIONARY_PAUSE_MS = 200;
  const DICTIONARY_ROWS = 10;
  let dictionaryTimer = null;
  let dictionaryFound = [];
  let dictionaryShown = DICTIONARY_ROWS;
  // What was searched last: the same text again (the list shown afresh
  // after a word was added) is searched at once, as nothing is being typed.
  let dictionarySearched = null;

  function dictionaryWanted() {
    return (
      view === 'words' &&
      filterSelect.value === '' &&
      !cardsPanel.selecting() &&
      searchInput.value.trim() !== ''
    );
  }

  function searchDictionary() {
    clearTimeout(dictionaryTimer);
    if (!dictionaryWanted()) {
      dictionaryPart.hidden = true;
      return;
    }
    dictionaryPart.hidden = false;
    const typed = searchInput.value.trim();
    const again = typed === dictionarySearched && Boolean(getDictionary());
    const pause = again ? 0 : DICTIONARY_PAUSE_MS;
    if (!again) {
      dictionaryShown = DICTIONARY_ROWS; // "Show more" starts over
    }
    dictionarySearched = typed;
    dictionaryTimer = setTimeout(async () => {
      if (!getDictionary()) {
        dictionaryNote.textContent = t('words.openingDictionary');
      }
      await loadDictionary();
      const dictionary = getDictionary();
      const readyListWords = dictionaryLoader.readyListWords();
      // Typed on meanwhile, or gone elsewhere: a later search takes over.
      if (searchInput.value.trim() !== typed || !dictionaryWanted()) {
        return;
      }
      if (!dictionary) {
        dictionaryNote.textContent = t('words.dictionaryFailed');
        dictionaryList.replaceChildren();
        return;
      }
      const have = new Set(data.words().map((word) => word.id));
      const seen = new Set();
      dictionaryFound = [
        ...(/\p{Script=Han}/u.test(typed) ? lookUpByCharacters(dictionary, typed, readyListWords) : []),
        ...lookUpByLetters(dictionary, typed, readyListWords),
      ].filter((entry) => {
        const id = wordId(entry);
        const fresh = !have.has(id) && !seen.has(id);
        seen.add(id);
        return fresh;
      });
      showDictionaryRows();
    }, pause);
  }

  function showDictionaryRows() {
    dictionaryNote.textContent =
      dictionaryFound.length > 0 ? '' : t(data.words().length === 0 ? 'words.noneMatch' : 'words.noOtherWords');
    dictionaryList.replaceChildren(
      ...dictionaryFound.slice(0, dictionaryShown).map((entry) => {
        const row = document.createElement('li');
        row.append(entryRow(entry, null, getSettings(), { onTap: () => wordPage.openEntry(entry) }));
        return row;
      }),
    );
    const more = dictionaryFound.length - dictionaryShown;
    dictionaryMore.hidden = more <= 0;
    dictionaryMore.textContent = t('words.showMore', { count: more });
  }

  dictionaryMore.addEventListener('click', () => {
    dictionaryShown += 2 * DICTIONARY_ROWS;
    showDictionaryRows();
  });

  // The dictionary is fetched as soon as the search box is tapped on the
  // Words tab, so that it is usually there by the time a word is typed.
  searchInput.addEventListener('focus', () => {
    if (view === 'words') {
      loadDictionary();
    }
  });

  // Adds a dictionary entry to a deck as one of your words, as a word typed
  // on a deck's page would be: the meaning proposed from the dictionary's, the
  // Taiwan reading where it is asked for. A word you have is put in the deck
  // as well. Returns 'added', 'put in deck' or 'already there'.
  async function addEntry(entry, deckId) {
    const asks = asksFor();
    const checked = checkWord({
      traditional: entry.traditional,
      simplified: entry.simplified,
      pinyin: entry.pinyin,
      pinyinTaiwan: asks.taiwan ? entry.pinyinTaiwan || '' : '',
      definition: proposeMeaning(entry.meanings, getSettings().meaningDetail),
      cardScript: '',
    });
    if (checked.problem) {
      return 'already there';
    }
    const { toAdd } = newWordRecords([checked.word], data.words(), Date.now());
    const existing = toAdd.length === 0 ? data.words().find((word) => word.id === wordId(checked.word)) : null;
    if (existing && existing.decks.includes(deckId)) {
      return 'already there';
    }
    await putAll('words', [withDeck(existing || toAdd[0], deckId)]);
    await afterChange();
    return existing ? 'put in deck' : 'added';
  }

  // ---- Taking the leeches elsewhere ----

  // Saves text as a file in the device's Downloads folder (see downloadBackup
  // in main.js for how).
  function downloadText(text, fileName) {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    link.download = fileName;
    link.click();
    URL.revokeObjectURL(link.href);
  }

  const scriptOfWord = (word) => scriptFor(word, getSettings());

  // With your own ways to remember them (ownTips.js).
  byId('leech-list-button').addEventListener('click', async () => {
    downloadText(leechList(shownLeeches, scriptOfWord, formatPinyin, await loadOwnTips()), 'yutu-chinese-leeches.tsv');
  });

  // The clipboard is what "copy" fills and "paste" empties. A page may only
  // write to it at an https or localhost address; elsewhere, or if the
  // browser refuses, the prompt is saved as a file instead.
  byId('leech-prompt-button').addEventListener('click', async () => {
    const prompt = leechPrompt(shownLeeches, scriptOfWord, formatPinyin, await loadOwnTips());
    try {
      await navigator.clipboard.writeText(prompt);
      listNote.textContent = t('words.copied');
    } catch {
      downloadText(prompt, 'yutu-chinese-leeches-prompt.txt');
      listNote.textContent = t('words.savedInstead');
    }
  });

  // ---- "Learn it now" ----
  //
  // After a word is added (the owner, 2026-10-16, from a tester who wanted to
  // learn a word just added without looking for it): the word goes to the
  // front of the line, and Learn opens on the deck it
  // was added to. Offered in the panel for adding and on the word's page
  // after adding it from the dictionary (wordPage.js).
  async function learnNow(wordIdToLearn, deckId) {
    const word = data.words().find((entry) => entry.id === wordIdToLearn);
    if (word) {
      await putAll('words', [{ ...word, order: orderForStudyingNext(data.words()) }]);
      await afterChange();
    }
    studyDeck(deckId, 'learn');
  }

  return {
    addReadyLevels: (listId, levels) => readyDecks.addReadyLevels(listId, levels),
    readyEntries: (listId) => dictionaryLoader.readyEntries(listId),
    noteOf: (word) => wordPage.noteOf(word),
    // The list of grammar patterns (grammarPage.js), from the menu.
    openGrammar: () => wordPage.openGrammar(),
    // A pattern's page, for its lesson and its card in Review (grammarPage.js).
    grammarPage: () => wordPage.grammar,
    // Adds a sentence to a deck (addSentenceForm.js), for the setting
    // addExampleSentences (main.js).
    addSentence: (sentence, deckId) => sentenceForm.addSentence(sentence, deckId),
    tappableText: (element, text, script) => wordPage.tappableText(element, text, script),
    // The line of a word's measure words for a card (wordPage.js).
    measureLineFor: (word, script) => wordPage.measureLineFor(word, script),
    // A text's dictionary entries (lookUp in dictionary.js), the dictionary
    // fetched the first time: for a leech's link in Review (leechHelp.js).
    lookUp: async (text) => {
      await loadDictionary();
      const dictionary = getDictionary();
      return dictionary ? lookUp(dictionary, text) : [];
    },

    // Opens a word's panel from elsewhere in the app (Review's "Edit word").
    // Returns a promise for what became of the word once the panel is closed:
    //   changed: true if anything was saved
    //   word:    the word record as it is now; null if it was removed
    async edit(word) {
      applySettings();
      await data.settled();
      renderDecks();
      return wordDialog.edit(data.words().find((entry) => entry.id === word.id) || word);
    },

    // Opens a word's page from elsewhere in the app (Review's "About this
    // word"); thisCard: the card it was opened from (see wordPage.js).
    // options: formsOpen, its forms in the other script unfolded (from a
    // card in that script).
    async showWord(word, thisCard = null, { formsOpen = false } = {}) {
      applySettings();
      await data.settled();
      formsOpenNext = formsOpen;
      wordPage.open(data.words().find((entry) => entry.id === word.id) || word, thisCard);
    },

    // keepPlace: coming back from practicing a word (main.js), to the deck
    // page or list as it was left, not the front page.
    async show(newView, { keepPlace = false } = {}) {
      view = newView || view;
      if (keepPlace) {
        newView = undefined;
      }
      // Coming to the Decks tab always shows My decks (the owner,
      // 2026-10-14), whichever section was showing before. Done before
      // anything is waited for, so a tap on Ready-made decks right after is
      // not undone.
      if (newView === 'decks') {
        showSection(false);
      }
      // Another screen: a deck opened from a word's page goes up as usual,
      // and selecting ends, as on leaving a deck's page.
      if (newView) {
        cameFromWord = null;
        cardsPanel.stopSelecting();
      }
      // A tip the first time each tab is opened (tips.js). Before the decks
      // are drawn, which asks for the tip about deck rows: the tab's own
      // comes first.
      if (newView) {
        document.dispatchEvent(new CustomEvent('screen-shown', { detail: newView }));
      }
      // Coming to the Decks tab always shows the front page, with the decks,
      // and never opens one by itself (the owner, 2026-10-14: having
      // "Chinese 中文" open to begin with misled new learners, above all
      // after adding an HSK or TOCFL level). Before anything is waited for,
      // like the section.
      if (newView === 'decks' || openDeckId === undefined) {
        openDeckId = null;
        decksPanel.stopEditing();
        renderDecks(); // at once, from what was read before; again below
        showView();
      }
      applySettings();
      await data.settled();
      renderDecks();
      showView();
      renderList();
      addWordForm.showSuggestions();
    },
  };
}
