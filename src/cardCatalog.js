// The card catalog: which cards a word can have, and in which script.
//
// One place answers this for every part of the app that asks (Review, Learn
// and its lesson, practice at the end of Review, the Progress tab), so they
// can't disagree:
//   - which kinds of card Review asks of a word (hasCardType)
//   - which steps a lesson teaches it (lessonStepsFor): the same kinds,
//     except that a suspended card is still taught (the owner, 2026-12-02:
//     someone going through a word's lesson again does all of it)
//   - its cards in the other script, with "Also read" on (otherCardsOf)
//   - the script it is studied in (scriptOf)
//   - its reading and tone answers, which need the tone table (readingOf,
//     toneAnswersOf)
//   - whether its writing was taught in Learn (taughtInLearn)
// It knows nothing of what is on screen: Review's deck choice
// (studiedCardType) and the card up now (cardScript) stay in review.js.
//
// Words found to have no stroke data in a script (a rare form such as 幇)
// are reported as they come up (markUnwritable) and can't have a writing
// card in that script; noted per script, since a character may have data in
// one and not the other. Kept in memory only, so they are looked for again
// after each start (docs/pitfalls.md, "A writing card is shown only once its
// stroke data is known to be there").
//
// The word records come and go with the callers; the catalog keeps only the
// tone table and the words with no stroke data. See docs/cards.md, "The card
// catalog".

import { CARD_TYPES, cardIdFor, lessonSteps, sentenceLessonSteps } from './session.js';
import { toneAnswers, readingsFor } from './tones.js';
import { scriptFor } from './words.js';
import { isSuspended } from './leeches.js';
import { isSentence, sentenceCardTypes } from './sentences.js';
import { isRadical, RADICAL_CARD_TYPES } from './radicals.js';
import { isPatternCard } from './grammar.js';
import { differingPairs } from './otherScript.js';

// import() fetches the tone table as its own file, so it doesn't make the
// main program bigger.
const importToneTable = () => import('../data/cedict/tones.json').then((module) => module.default);

const otherScriptThan = (script) => (script === 'traditional' ? 'simplified' : 'traditional');

// getSettings:   () → the settings object (settings.js), read at every
//                question, so a setting changed counts at once
// loadToneTable: optional; () → a promise for the tone table
//                (data/cedict/README.md). Tests pass their own.
export function createCardCatalog({ getSettings, loadToneTable = importToneTable }) {
  // The tone table, once loaded (load). Supplies Taiwan readings and tone
  // variants; without it tones are judged against the word list alone.
  let toneTable = null;
  // Word ID → the scripts it turned out to have no stroke data in.
  const unwritable = new Map();

  // Loads the tone table, if it isn't loaded yet. main.js loads it with
  // the words at startup, and Review waits for it after each change of
  // them; a failed load is tried again next time.
  async function load() {
    if (toneTable === null) {
      toneTable = await loadToneTable().catch(() => null);
    }
  }

  function scriptOf(word) {
    return scriptFor(word, getSettings());
  }

  // Which reading of a word to show and expect, going by the pronunciation
  // setting.
  function readingOf(word) {
    return readingsFor(word, getSettings().pronunciation, toneTable);
  }

  // The tone answers for a word, or null if it can't have a tone card (the
  // pinyin must have one syllable per character). The tone table is keyed
  // by traditional characters, whatever script is shown.
  function toneAnswersOf(word) {
    const reading = readingOf(word);
    return toneAnswers(
      Array.from(word.traditional),
      reading.primary,
      reading.other,
      toneTable,
      getSettings().pronunciation !== 'mainlandOnly',
      word.pinyinAlso,
    );
  }

  // True if the word can have a tone card: toneAnswersOf, kept per word.
  // Planning Review asks it of every word at every card, and splitting each
  // reading into syllables again each time took a tenth of a second on a
  // tablet (the speed review, 2026-12-03). The answer is worked out again if
  // anything it depends on has changed: the pronunciation setting, the tone
  // table (read once after startup), or the word's forms and readings.
  const toneFitKept = new WeakMap();
  function canHaveToneCard(word) {
    const inputs = [getSettings().pronunciation, toneTable, word.traditional, word.simplified, word.pinyin, word.pinyinTaiwan, word.pinyinAlso];
    const kept = toneFitKept.get(word);
    if (kept && kept.inputs.every((input, index) => input === inputs[index])) {
      return kept.fits;
    }
    const fits = toneAnswersOf(word) !== null;
    toneFitKept.set(word, { inputs, fits });
    return fits;
  }

  // The word turned out to have no stroke data in this script (Review found
  // it while loading a writing card or a lesson's writing step).
  function markUnwritable(word, script) {
    const scripts = unwritable.get(word.id) ?? new Set();
    scripts.add(script);
    unwritable.set(word.id, scripts);
  }

  function canBeWritten(word, script) {
    return !unwritable.get(word.id)?.has(script);
  }

  // True if the word can have this kind of card, suspended or not: the kind
  // is switched on (sentences have settings of their own), a radical has
  // only meaning and writing cards, writing needs stroke data in `script`,
  // and a tone card a reading with one syllable per character.
  function kindFits(word, type, script) {
    const settings = getSettings();
    // A grammar pattern's card is one kind only. The settings for sentences
    // don't turn it off; "Remove them from Review" does, once grammar in
    // Learn is off (grammarSetting.js).
    if (isPatternCard(word)) {
      return type === 'meaning' && (settings.grammarInLearn !== false || settings.grammarCards !== false);
    }
    const wanted = isSentence(word) ? sentenceCardTypes(settings) : settings.enabledTypes;
    if (!wanted.includes(type)) {
      return false;
    }
    if (isRadical(word) && !RADICAL_CARD_TYPES.includes(type)) {
      return false;
    }
    if (type === 'writing') {
      return canBeWritten(word, script);
    }
    if (type === 'tone') {
      return canHaveToneCard(word);
    }
    return true;
  }

  // True if Review asks this kind of card of the word, in the script it is
  // studied in. A suspended card does not come up (see leeches.js).
  function hasCardType(word, type) {
    return !isSuspended(word, type) && kindFits(word, type, scriptOf(word));
  }

  // A word's cards in the other script: { script, types }, or null. Only for
  // a word whose forms were learned (`formsLearnedAt`, otherScript.js), with
  // the setting on; the kinds are the setting's. None for a word written
  // alike, or differing only by a variant (么 → 幺), nor for a sentence or a
  // radical.
  function otherCardsOf(word) {
    const settings = getSettings();
    if (
      settings.otherScript === 'off' ||
      word.formsLearnedAt === undefined ||
      differingPairs(word).length === 0 ||
      isSentence(word) ||
      isRadical(word)
    ) {
      return null;
    }
    const script = otherScriptThan(scriptOf(word));
    const types = CARD_TYPES.filter(
      (type) =>
        settings.otherScriptTypes.includes(type) &&
        !isSuspended(word, type) &&
        (type !== 'writing' || canBeWritten(word, script)) &&
        (type !== 'tone' || canHaveToneCard(word)),
    );
    return { script, types };
  }

  // The steps of the word's lesson (lessonSteps and sentenceLessonSteps in
  // session.js), for writing it in `script`. The same kinds as Review asks,
  // suspended or not. A sentence's word to fill in is written only when its
  // writing card asks for that word.
  // newWord: true in Learn and a lesson repeated, false for a new writing
  //          card in Review
  function lessonStepsFor(word, { newWord, script }) {
    if (isSentence(word)) {
      return sentenceLessonSteps({
        canWriteGap:
          kindFits(word, 'writing', script) && getSettings().sentenceWriting === 'word' && Boolean(word.cloze),
      });
    }
    return lessonSteps({
      newWord,
      toneCardsOn: kindFits(word, 'tone', script),
      canHaveToneCard: true,
      canBeWritten: kindFits(word, 'writing', script),
    });
  }

  // True if the word's writing was taught in the Learn tab, so that its new
  // writing card in Review needs no lesson: the word was learned there
  // (`learnedAt`), and its writing card is not one to learn again in the
  // other script, which has a card of its own already studied. (A word
  // learned in one script and switched to the other before its writing card
  // was ever reviewed gets no lesson either; rare enough to leave.)
  // cards: a Map from card ID to card, those studied
  function taughtInLearn(word, cards) {
    if (word.learnedAt === undefined) {
      return false;
    }
    const script = scriptOf(word);
    const otherId = cardIdFor(word, 'writing', otherScriptThan(script));
    return otherId === cardIdFor(word, 'writing', script) || !cards.has(otherId);
  }

  return {
    load,
    scriptOf,
    readingOf,
    toneAnswersOf,
    markUnwritable,
    hasCardType,
    otherCardsOf,
    lessonStepsFor,
    taughtInLearn,
  };
}
