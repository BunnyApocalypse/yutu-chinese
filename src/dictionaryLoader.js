// The dictionary and the ready-made lists, each fetched once and kept (moved
// here from wordsPanel.js on 2026-10-17, when it was split by screen). The
// add form, a word's page, the Words tab's search and the ready-made decks
// all use them. No page code here: who wants to know when the dictionary or
// the usual readings have arrived passes onReady.

import { readDictionary, lookUp, otherScriptForm, readTypedPinyin, readsAs, sentenceInBothScripts } from './dictionary.js';
import { parseReadyList, tidyPinyin } from './words.js';
// "?url" makes Vite hand us the file's address instead of its contents, so
// the dictionary stays a separate file that is only fetched when needed.
import dictionaryUrl from '../data/cedict/dictionary.tsv?url';
// Small (the words written several ways), so it goes in with the code.
import preferredFormsText from '../data/cedict/preferred-forms.tsv?raw';
// The ready-made lists are separate files in the same way (data/wordlists/).
import hsk2025Url from '../data/wordlists/hsk/hsk-2025.tsv?url';
import hsk3Url from '../data/wordlists/hsk/hsk-3.0.tsv?url';
import hsk2Url from '../data/wordlists/hsk/hsk-2.0.tsv?url';
import tocflUrl from '../data/wordlists/tocfl/tocfl.tsv?url';
import radicalsUrl from '../data/wordlists/radicals/radicals.tsv?url';

// Where each ready-made list is fetched from, by the `data-list` of its row
// in the Ready-made decks section (index.html). 'hsk-3.0', the list of 2021,
// has no row any more: devices have its decks, and it has 1,283 words the
// new one lacks.
const READY_LIST_URLS = { 'hsk-2025': hsk2025Url, 'hsk-3.0': hsk3Url, 'hsk-2.0': hsk2Url, tocfl: tocflUrl, radicals: radicalsUrl };

// onReady(): called when the dictionary has arrived, and again when the
// usual readings have (the add form's suggestions are shown afresh then).
export function createDictionaryLoader(onReady) {
  // The dictionary once it has been fetched (see dictionary.js), and the
  // fetch itself, so it is only made once.
  let dictionary = null;
  let dictionaryLoading = null;

  // The lists fetched so far: list ID → its entries (see parseReadyList).
  const readyLists = new Map();

  async function readyEntries(listId) {
    if (!readyLists.has(listId)) {
      const response = await fetch(READY_LIST_URLS[listId]);
      readyLists.set(listId, parseReadyList(await response.text()));
    }
    return readyLists.get(listId);
  }

  // The reading a word usually has, where the dictionary has several: the
  // first one the HSK 3.0 list of 2021 gives it (it goes from the lowest level
  // up, so that is the reading learned first: 行 xíng, not háng), else the
  // TOCFL list's, else that of the HSK list of 2025. By either
  // form; filled in once the lists are fetched, which happens with the
  // dictionary. (The dictionary itself lists a word's readings
  // alphabetically, which says nothing of which is usual.)
  const usualReading = new Map();
  // The words of these lists, the HSK list of 2021 first (it has 只 as zhǐ
  // before zhī, which the list of 2025 has at level 1 as a measure word):
  // what lists words looked up by pinyin the likeliest first
  // (lookUpByPinyin). Replaced, never changed,
  // since lookUpByPinyin keeps what it works out from it.
  let readyListWords = [];
  let usualReadingsLoading = null;
  function loadUsualReadings() {
    usualReadingsLoading =
      usualReadingsLoading ||
      Promise.all(['hsk-3.0', 'tocfl', 'hsk-2025'].map((listId) => readyEntries(listId).catch(() => [])))
        .then((lists) => {
          for (const entry of lists.flat()) {
            for (const form of [entry.simplified, entry.traditional]) {
              if (!usualReading.has(form)) {
                usualReading.set(form, entry.pinyin);
              }
            }
          }
          readyListWords = lists.flat();
          onReady();
        });
    return usualReadingsLoading;
  }

  // Returns a promise that is done once the dictionary is there, or could
  // not be fetched.
  function load() {
    if (!dictionaryLoading) {
      dictionaryLoading = fetch(dictionaryUrl)
        .then((response) => response.text())
        .then((text) => {
          dictionary = readDictionary(text, preferredFormsText);
          onReady();
          loadUsualReadings();
        })
        // Without the dictionary the fields are simply filled in by hand.
        .catch(() => {
          dictionaryLoading = null;
        });
    }
    return dictionaryLoading;
  }

  return {
    load,
    loadUsualReadings,
    readyEntries,
    // The dictionary, or null until it is there (or if it could not be fetched).
    get: () => dictionary,
    readyListWords: () => readyListWords,

    // The entry to fill in by itself: the one with the usual reading, if the
    // lists know it, otherwise the dictionary's first.
    likeliestEntry(entries, typed) {
      const usual = usualReading.get(typed);
      return entries.find((entry) => entry.pinyin === usual) || entries[0] || null;
    },

    // The dictionary's entry for a word of a list (readWordList's fillIn):
    // with `pinyin` null, the one with the usual reading; otherwise the one
    // read as the list writes it, in numbered pinyin or with tone marks.
    // null if there is none, or the dictionary isn't there.
    entryFor(characters, pinyin) {
      const entries = dictionary ? lookUp(dictionary, characters) : [];
      if (pinyin === null) {
        return this.likeliestEntry(entries, characters);
      }
      const numbered = tidyPinyin(pinyin);
      const typed = readTypedPinyin(pinyin);
      return (
        entries.find((entry) => entry.pinyin === numbered) ||
        (typed ? entries.find((entry) => readsAs(entry, typed)) : null) ||
        null
      );
    },

    // In which order a list line's two columns of characters are
    // (readWordList's scriptOrder): 'simplifiedFirst' if the dictionary has
    // a word written `first` in simplified and `second` in traditional,
    // 'traditionalFirst' the other way round, null if neither (or the
    // dictionary isn't there).
    scriptOrder(first, second) {
      const entries = dictionary ? lookUp(dictionary, first) : [];
      if (entries.some((entry) => entry.simplified === first && entry.traditional === second)) {
        return 'simplifiedFirst';
      }
      if (entries.some((entry) => entry.traditional === first && entry.simplified === second)) {
        return 'traditionalFirst';
      }
      return null;
    },

    // How a sentence of a list given in one script is written in both
    // (sentenceInBothScripts in dictionary.js): the script it is in is worked
    // out, `script` (the learner's) where the dictionary can't tell, and a
    // word written several ways gets the form of its usual reading. Without
    // the dictionary, both are the same.
    //
    // Returns { traditional, simplified }.
    sentenceForms(script, text) {
      if (!dictionary) {
        return { traditional: text, simplified: text };
      }
      return sentenceInBothScripts(dictionary, text, script, (entries, word) => this.likeliestEntry(entries, word));
    },

    // How a word typed in one script is written in both, for someone who is
    // only asked for one (`script` says which): from `tapped`, the dictionary
    // entry that was tapped to fill in the fields (if one was) or, failing
    // that, from the dictionary's entries for those characters. Where the
    // dictionary cannot tell, both are taken to be the same.
    //
    // Returns { traditional, simplified }.
    completeForms(script, characters, pinyin, tapped = null) {
      const other = script === 'traditional' ? 'simplified' : 'traditional';
      const entries = [...(tapped ? [tapped] : []), ...(dictionary ? lookUp(dictionary, characters) : [])];
      return {
        [script]: characters,
        [other]: otherScriptForm(entries, script, characters, pinyin),
      };
    },
  };
}
