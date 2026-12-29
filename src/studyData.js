// Study data: the one copy of the words, cards and decks held in memory.
//
// Review and Learn (review.js), the Decks and Words tabs (wordsPanel.js),
// Free practice and the Progress tab all read from here, so they never
// disagree and nothing hands its copy on to another. Saving still happens
// elsewhere (db.js, through the study log, the word's pop-up panel, the
// importers, sync): whoever saves tells this module afterwards, in one of
// three ways:
//
//   reload()                  everything is read afresh (an import, a sync,
//                             a change on the Decks tab)
//   reloadWord(word, oldId)   one word and its cards are read afresh, under
//                             its ID before too if it was renamed (its
//                             pop-up panel saved it)
//   keep({ words, added, cards, goneCardIds })
//                             records just saved are held as they are, with
//                             no reading (the study log's answers). Also
//                             what Learn holds before saving: "I know this
//                             word" waits for Undo (learn.js). `added`:
//                             words there were none of before (a grammar
//                             pattern learned, grammarLesson.js).
//
// (Moving the saving itself in here, so that nothing can save without the
// copy knowing, is a later step: docs/history.md.)
//
// After each change the screens are told what changed (onChange):
//   { everything: true }                       after reload()
//   { changed: [ids], gone: [ids], kept }      after reloadWord() or keep();
//                                              kept: true for keep()
//
// Reading and putting in place happen one at a time, in the order asked
// for. A change is put in place in one go, so nothing ever sees new words
// beside old cards. The records are shared, not copied: nothing changes
// them in place, a change replaces them.
//
// It knows nothing of IndexedDB: it reads through `store`, two functions.
// In the app those use db.js (main.js); in the tests, records in memory
// (tests/studyData.test.js). The same idea as `local` in sync.js.
//
//   store.readAll()      returns { words, cards, decks }, everything stored
//   store.readWord(word) returns { word, cards }: the word stored under
//                        word.id (undefined if there is none) and its cards

export function createStudyData({ store }) {
  // The words in list order (`order`); a new list after every change, so
  // that a reader can tell by `===` whether they changed (review.js does).
  let words = [];
  // Card ID → card. One Map, changed in place, as planSession takes it.
  const cards = new Map();
  let decks = [];
  // The cards as a list, made when asked for (cardList) and kept until the
  // cards change.
  let cardList = null;
  // Word ID → word, made when asked for (word) and kept until words change.
  let byId = null;
  let loaded = false;

  // The changes asked for, one after another.
  let queue = Promise.resolve();
  const listeners = [];
  // Called before anything is read (beforeReading).
  const beforeReads = [];

  function setWords(list) {
    words = list;
    byId = null;
  }

  function cardsChanged() {
    cardList = null;
  }

  function inListOrder(list) {
    // (Array sort keeps the order read for words with the same `order`.)
    return [...list].sort((a, b) => a.order - b.order);
  }

  // Tells every listener, one after another, waiting for each.
  async function tell(notice) {
    for (const listener of listeners) {
      await listener(notice);
    }
  }

  // Runs `change` after the changes asked for before it. A change that
  // failed doesn't stop the next one.
  function inTurn(change) {
    queue = queue.catch(() => {}).then(change);
    return queue;
  }

  async function readyToRead() {
    for (const before of beforeReads) {
      await before();
    }
  }

  return {
    // The words, in list order. Don't change the list: it is shared.
    words: () => words,

    // The word with this ID, or undefined.
    word(id) {
      if (!byId) {
        byId = new Map(words.map((word) => [word.id, word]));
      }
      return byId.get(id);
    },

    // Card ID → card (a Map; don't change it).
    cards: () => cards,

    // The cards as a list (don't change it).
    cardList() {
      if (!cardList) {
        cardList = [...cards.values()];
      }
      return cardList;
    },

    decks: () => decks,

    // Whether everything has been read at least once.
    loaded: () => loaded,

    // A promise for when the changes asked for so far are in place and the
    // screens have been told.
    settled() {
      return queue.catch(() => {});
    },

    // listener(notice) after every change (see above); it may return a
    // promise, which is waited for before the change is done.
    onChange(listener) {
      listeners.push(listener);
    },

    // before() is called, and waited for, before anything is read: what is
    // held but not yet saved is saved then, or the reading would undo it
    // (learn.js: "I know this word" waiting for Undo).
    beforeReading(before) {
      beforeReads.push(before);
    },

    reload() {
      return inTurn(async () => {
        await readyToRead();
        const all = await store.readAll();
        setWords(inListOrder(all.words));
        cards.clear();
        for (const card of all.cards) {
          cards.set(card.id, card);
        }
        cardsChanged();
        decks = all.decks;
        loaded = true;
        await tell({ everything: true });
      });
    },

    // word: the word as saved; oldId: its ID before, if it was renamed. A
    // word removed is not found and goes. Before everything has been read
    // once, everything is.
    reloadWord(word, oldId = word.id) {
      if (!loaded) {
        return this.reload();
      }
      return inTurn(async () => {
        await readyToRead();
        const { word: stored, cards: fresh } = await store.readWord(word);
        const ids = new Set([oldId, word.id]);
        const rest = words.filter((entry) => !ids.has(entry.id));
        setWords(inListOrder(stored ? [...rest, stored] : rest));
        for (const [id, card] of cards) {
          if (ids.has(card.wordId)) {
            cards.delete(id);
          }
        }
        for (const card of fresh) {
          cards.set(card.id, card);
        }
        cardsChanged();
        const gone = [...ids].filter((id) => !stored || id !== stored.id);
        await tell({ changed: stored ? [stored.id] : [], gone, kept: false });
      });
    },

    // Records just saved (or held for Undo), put in place at once, without
    // waiting for the changes in turn: what is waited for before reading
    // keeps its words here (beforeReading). A word is put in place of the
    // one held under its ID; one no longer held (removed meanwhile) is left
    // out. The listeners are told, not waited for.
    keep({ words: kept = [], added = [], cards: keptCards = [], goneCardIds = [] }) {
      const keptById = new Map(kept.map((word) => [word.id, word]));
      if (keptById.size > 0) {
        setWords(words.map((entry) => keptById.get(entry.id) ?? entry));
      }
      const newOnes = added.filter((word) => !words.some((entry) => entry.id === word.id));
      if (newOnes.length > 0) {
        setWords([...words, ...newOnes]);
      }
      for (const id of goneCardIds) {
        cards.delete(id);
      }
      for (const card of keptCards) {
        cards.set(card.id, card);
      }
      if (keptCards.length > 0 || goneCardIds.length > 0) {
        cardsChanged();
      }
      const changed = new Set([...keptById.keys(), ...newOnes.map((word) => word.id), ...keptCards.map((card) => card.wordId)]);
      tell({ changed: [...changed], gone: [], kept: true }).catch((error) => console.error(error));
    },
  };
}
