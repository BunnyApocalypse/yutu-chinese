// The learner's forms in the other script, held in one place (docs/cards.md,
// "Reading the other script"): the change table they are worked out from,
// which words still have forms to learn and in what order, and where else
// each change is. Read by Learn (the forms' steps in formsLesson.js), Review (the
// tip under a card in the other script), the word's page (its fold-out) and
// the menu (the count). No page here: what is shown is built by formsFlow.js.
//
// The rules themselves are in otherScript.js (formsToLearn, whereElse); this
// file applies them to the words and cards held in memory (studyData.js) and
// keeps the result until those change.
//
// createOtherScriptForms({ data, getSettings, load })
//   data:        the words and cards (studyData.js): words(), cards()
//   getSettings: () => the current settings (`otherScript`, `script`,
//                `bothScripts`)
//   load:        () => a promise for { table, morePairs } (loadForms in
//                formsLoader.js; a small one in the tests)

import { formsToLearn, whereElse, differingPairs, changesOfWord } from './otherScript.js';
import { keyOf, needsLearning } from './scriptKeys.js';
import { scriptFor } from './words.js';
import { isSentence } from './sentences.js';
import { isRadical } from './radicals.js';

export function createOtherScriptForms({ data, getSettings, load }) {
  // { table, morePairs } once loaded; null until then.
  let forms = null;
  // The loading under way, so that it happens once.
  let loading = null;
  // What is left to learn and which words have each change, with what it was
  // worked out from (see state()).
  let memo = null;

  // The learned words, in the order learned (their first review, for words
  // from before Learn or brought over), sentences and radicals left out.
  function learnedInOrder() {
    const firstSeen = new Map();
    for (const card of data.cards().values()) {
      if (card.firstReviewedAt < (firstSeen.get(card.wordId) ?? Infinity)) {
        firstSeen.set(card.wordId, card.firstReviewedAt);
      }
    }
    return data.words()
      .filter((word) => !isSentence(word) && !isRadical(word))
      .map((word) => [word, Math.min(word.learnedAt ?? Infinity, firstSeen.get(word.id) ?? Infinity)])
      .filter(([, at]) => at !== Infinity)
      .sort((a, b) => a[1] - b[1])
      .map(([word]) => word);
  }

  // What is left to learn: [{ word, keys }] (formsToLearn); and with it
  // which learned words have each change (`byKey`, key → words in the order
  // learned), for "where else it changes": looked up, not searched for
  // (2026-11-09: searching all of the owner's 2,456 words for each change
  // took 1.7 s a step on a tablet's speed). Worked out again only when the
  // words or cards or the settings it depends on have changed.
  // Only once loaded.
  function state() {
    const settings = getSettings();
    if (
      memo?.words === data.words() &&
      memo.cards === data.cards().size &&
      memo.mode === settings.otherScript &&
      memo.script === settings.script
    ) {
      return memo;
    }
    const learned = learnedInOrder();
    // The learner's own pairs added to the table (those not in the lists).
    forms.table.add(learned.flatMap(differingPairs));
    const items = formsToLearn(learned, { mode: settings.otherScript, changesOf: forms.table.changesOf });
    const byKey = new Map();
    for (const word of learned) {
      for (const change of changesOfWord(word, forms.table.changesOf)) {
        const key = keyOf(change);
        if (!byKey.has(key)) {
          byKey.set(key, []);
        }
        byKey.get(key).push(word);
      }
    }
    memo = { words: data.words(), cards: data.cards().size, mode: settings.otherScript, script: settings.script, items, byKey };
    return memo;
  }

  // Loads what the changes are worked out from, the first time; a promise
  // for { table, morePairs }. Loaded whatever the setting: the word's page
  // shows the forms with "Both" scripts too.
  function loadOnce() {
    if (!loading) {
      loading = load().then((loaded) => {
        forms = loaded;
        return forms;
      });
      // A failed load may be tried again.
      loading.catch(() => {
        loading = null;
      });
    }
    return loading;
  }

  // The script the word's cards are in and the other one: { own, other }.
  function viewOf(word) {
    const own = scriptFor(word, getSettings());
    return { own, other: own === 'traditional' ? 'simplified' : 'traditional' };
  }

  // The word's changes that are learned (needsLearning), each once; empty
  // before load().
  function changesToShow(word) {
    return forms ? changesOfWord(word, forms.table.changesOf).filter(needsLearning) : [];
  }

  return {
    load: loadOnce,

    // Whether load() has finished.
    loaded: () => forms !== null,

    // The change table (scriptKeys.js); null until loaded.
    table: () => forms?.table ?? null,

    // The script the word's cards are in and the other one: { own, other }.
    viewOf,

    // The words with forms still to learn, in the order to learn them:
    // [{ word, keys }]. Empty with the setting off or before load().
    waiting() {
      if (!forms || getSettings().otherScript === 'off') {
        return [];
      }
      return state().items;
    },

    // Where else a change is: the learner's other words with it, then
    // characters from the lists, { words, characters } (whereElse in
    // otherScript.js). `word` is left out, as it is now held. Only once
    // loaded.
    elsewhere(change, word) {
      const key = keyOf(change);
      return whereElse(key, {
        words: state().byKey.get(key) ?? [],
        except: data.word(word.id) ?? word,
        morePairs: forms.morePairs,
        changesOf: forms.table.changesOf,
      });
    },

    // The word's changes that are learned (needsLearning), each once; empty
    // before load().
    changesToShow,

    // For the word's page: { script, changes } (the other script, and the
    // changes to show, maybe none), for every word written differently in
    // the two scripts, learned or not (the owner, 2026-11-09: folded, it
    // hides nothing), for someone using both ("Both" scripts, or "Also read"
    // on); null for any other. Loads the forms if they aren't yet.
    async forPage(word) {
      const settings = getSettings();
      if (
        (settings.otherScript === 'off' && !settings.bothScripts) ||
        differingPairs(word).length === 0 ||
        isSentence(word) ||
        isRadical(word)
      ) {
        return null;
      }
      await loadOnce();
      state(); // the learner's own pairs added to the table
      return { script: viewOf(word).other, changes: changesToShow(word) };
    },
  };
}
