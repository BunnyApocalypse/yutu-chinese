// Learning the forms in the other script, in Learn.
//
// The owner, 2026-11-09 (docs/cards.md, "Reading the other script"): with
// "Also read simplified" on, Learn's deck chooser has "简体字 forms" before
// the decks. Chosen, Learn takes the learner's words that teach a change
// between the scripts (formsToLearn in otherScript.js), one at a time, in
// three steps (formsFlow.js): what changed, where else it changes, and
// reading the word alone. At the end the word has `formsLearnedAt`, and
// its cards in the other script come up in Review (otherCardsOf). "I can
// read this" answers those cards Easy, as "I know this word" does. A
// sitting is five words; "Learn 5 more forms" at its end goes on, so the
// learner sets the pace. Nothing comes by itself.
//
// Out of review.js since 2026-12-26 (docs/cards.md): Review and Learn call it
// while the forms are chosen, and it asks them for the screen and the card.

import { FORMS_STEPS, changeShown, changedFace, elsewhereFace, readFace, summaryList, formsContext } from './formsFlow.js';
import { fillMixed, langFor } from './lang.js';
import { nextInForms } from './nextScreen.js';
import { stripBox, stripBoxes, endHeading, endLine } from './studyScreen.js';
import { t } from './text.js';

// The entry's ID in the deck chooser (no deck has it: deck IDs are random).
export const FORMS_CHOICE = '#forms';
const FORMS_PER_SITTING = 5;

// The notes above the card, a step at a time.
const FORM_NOTES = {
  changed: 'learnForms.noteChanged',
  elsewhere: 'learnForms.noteElsewhere',
  read: 'learnForms.noteRead',
};

// elements: typeElement, countsElement, lessonNote, skipLessonButton,
//           lessonNextButton, cardFace (review.js)
// screen:    the study screen (studyScreen.js)
// settings:  the current settings
// forms:     the learner's forms (otherScriptForms.js)
// data, history, log: the words and cards, the past reviews, and what saves
//            (studyData.js, reviewHistory.js, studyLog.js)
// stopwatch: the time on the card (timing.js)
// helpers:   what formsContext needs (formsFlow.js)
// load():    loads the forms (ensureForms in review.js); a promise
// isOpen():  whether Learn is on screen
// putUp(word): makes the word the one on the card
// clearFace(word): the card's face emptied for a step, the room above it kept
// speak():   says the word on the card
// showEnd(what): shows an end with no card up (what: as screen.end)
// setAtEnd(on): whether the end of the sitting is on screen
export function createFormsLesson(
  { typeElement, countsElement, lessonNote, skipLessonButton, lessonNextButton, cardFace },
  { screen, settings, forms, data, history, log, stopwatch, helpers, load, isOpen, putUp, clearFace, speak, showEnd, setAtEnd },
) {
  // True while Learn shows the forms (chosen in the deck chooser, or from
  // Review's end), until a deck is chosen or Learn is left.
  let chosen = false;
  // The word on screen: { item, steps, index, shown } (shown: its reading,
  // at the last step).
  let lesson = null;
  // The sitting: { size, items } (items: those learned, in order).
  let batch = null;

  // The other script of the deck as a whole (Settings), for its name.
  const otherScript = () => (settings.script === 'traditional' ? 'simplified' : 'traditional');
  // One of two texts, by that script.
  const byScript = (simplified, traditional) => (otherScript() === 'simplified' ? simplified : traditional);

  const newBatch = (waiting) => ({ size: Math.min(FORMS_PER_SITTING, waiting), items: [] });

  // What Learn shows on the forms: the next word's steps, or the end of the
  // sitting, or that there is nothing left.
  async function show() {
    if (!forms.loaded()) {
      showEnd({ message: t('learnForms.loading') });
      await load();
      if (!isOpen() || !chosen) {
        return;
      }
    }
    const waiting = forms.waiting();
    countsElement.textContent = t('learnForms.counts', { count: waiting.length });
    batch ??= newBatch(waiting.length);
    const next = nextInForms({ size: batch.size, learned: batch.items.length, waiting: waiting.length });
    setAtEnd(next !== 'word');
    if (next === 'summary') {
      showSummary(waiting.length);
    } else if (next === 'noneWaiting') {
      showEnd({ message: t('learnForms.noneLeft') });
    } else {
      startWord(waiting[0]);
    }
  }

  function startWord(item) {
    // "Where else it changes" only when there is somewhere else.
    const somewhereElse = item.keys.some((change) => {
      const found = forms.elsewhere(change, item.word);
      return found.words.length > 0 || found.characters.length > 0;
    });
    const steps = FORMS_STEPS.filter((step) => step !== 'elsewhere' || somewhereElse);
    lesson = { item, steps, index: 0, shown: false };
    putUp(item.word);
    showStep();
  }

  function showStep() {
    const { item, steps, index, shown } = lesson;
    const step = steps[index];
    const { word } = item;
    const context = formsContext(word, forms, helpers);
    typeElement.textContent = t('learnForms.step', { step: index + 1, steps: steps.length });
    lessonNote.textContent = t(FORM_NOTES[step], { inScript: t(context.view.other === 'simplified' ? 'learnForms.inSimplified' : 'learnForms.inTraditional') });
    lessonNote.hidden = false;
    skipLessonButton.textContent = t('learnForms.canRead');
    skipLessonButton.hidden = false;
    clearFace(word);
    const parts =
      step === 'changed'
        ? changedFace(item, context)
        : step === 'elsewhere'
          ? elsewhereFace(item, context)
          : readFace(word, shown, context);
    cardFace.classList.toggle('with-tip', step === 'changed');
    cardFace.classList.toggle('forms-list', step === 'elsewhere');
    cardFace.replaceChildren(...parts);
    showStrip();
    lessonNextButton.hidden = false;
    const last = batch.items.length + 1 >= batch.size;
    lessonNextButton.textContent =
      step !== 'read'
        ? t('study.lessonNextButton')
        : !shown
          ? t('learnForms.show')
          : t(last ? 'review.done' : 'learnForms.nextForm');
  }

  // The top line: the sitting's words as small boxes, each with the new form
  // it teaches (争), as today's words in Learn.
  function showStrip() {
    const box = (kind, item) => {
      const view = forms.viewOf(item.word);
      const text = item.keys.length > 0 ? changeShown(item.keys[0], item.word, forms.table(), view).after : item.word[view.other];
      return stripBox(kind, { text, lang: langFor(view.other) });
    };
    const done = batch.items.length;
    const size = Math.max(batch.size, done + 1);
    screen.strip({
      label: t('learnForms.todaysForms', { learned: done, size }),
      boxes: stripBoxes({
        learned: batch.items.map((item) => box('learned', item)),
        done,
        current: box('current', lesson.item),
        size,
        step: lesson.index,
        steps: lesson.steps.length,
      }),
    });
  }

  // The end of the sitting: its words with the changes they taught, "Review
  // them now" and "Learn 5 more forms".
  function showSummary(waiting) {
    const heading = endHeading('');
    fillMixed(
      heading,
      t(byScript('learnForms.summarySimplified', 'learnForms.summaryTraditional'), { count: batch.items.length }),
      otherScript(),
    );
    const list = summaryList(batch.items, formsContext(batch.items[0].word, forms, helpers));
    showEnd({
      message: [heading, list, endLine(t('review.summaryCards'), 'done-next')],
      summary: true,
      buttons: {
        reviewNow: t('review.reviewNow'),
        learnNext: waiting > 0 && { text: t('learnForms.learnMore', { count: Math.min(FORMS_PER_SITTING, waiting) }), main: false },
      },
    });
  }

  // Leaves the steps: the buttons they relabeled get their own text back.
  function endSteps() {
    lesson = null;
    lessonNextButton.textContent = t('study.lessonNextButton');
    skipLessonButton.textContent = t('review.skipLessonButton');
    cardFace.classList.remove('forms-list');
  }

  // The word's forms are learned: `formsLearnedAt`, and its cards in the
  // other script start in Review. known: "I can read this", those cards
  // answered Easy (markedKnown).
  // (One tap at a time: a second before the first is saved would save its
  // reviews twice, 2026-12-26.)
  let finishing = false;
  async function finish(known) {
    if (finishing || lesson === null) {
      return;
    }
    finishing = true;
    try {
      await saveLearned(known);
    } finally {
      finishing = false;
    }
  }

  async function saveLearned(known) {
    const { item } = lesson;
    const word = data.words().find((entry) => entry.id === item.word.id) ?? item.word;
    stopwatch.stop();
    const { word: saved, cards, reviews } = await log.formsLearned(word, data.cardList(), known);
    data.keep({ words: [saved], cards });
    history.add(reviews);
    batch?.items.push({ ...item, word: saved });
    endSteps();
    // (Unless Learn was left, or a deck chosen, while it was saved.)
    if (chosen && isOpen()) {
      show();
    }
  }

  return {
    isChosen: () => chosen,
    // Whether a word's steps are on the card.
    isUp: () => lesson !== null,

    // Chooses the forms, or leaves them; either way a sitting starts afresh.
    choose(on) {
      chosen = on;
      batch = null;
      endSteps();
    },
    show,

    // "Next step", or a tap on the card.
    async nextStep() {
      if (lesson.steps[lesson.index] === 'read' && !lesson.shown) {
        lesson.shown = true;
        showStep();
        if (settings.sound === 'auto') {
          speak();
        }
        return;
      }
      if (lesson.index + 1 < lesson.steps.length) {
        lesson.index += 1;
        showStep();
        return;
      }
      await finish(false);
    },
    // "I can read this".
    known: () => finish(true),
    // "Learn 5 more forms".
    more() {
      batch = newBatch(forms.waiting().length);
      show();
    },

    // In Review with nothing due, while forms wait: "Learn 简体字 forms · 12"
    // under "Learn new words" (a button for screen.end, or false; main.js
    // opens Learn on them).
    reviewButton() {
      const count = forms.waiting().length;
      return (
        count > 0 && {
          fill: (button) =>
            fillMixed(button, t(byScript('learnForms.reviewButtonSimplified', 'learnForms.reviewButtonTraditional'), { count }), otherScript()),
        }
      );
    },

    // The chooser's entry for the forms, in Learn while there are some (or
    // they are being learned): { id, label, note, script, title }, or null.
    chooserEntry() {
      if (settings.otherScript === 'off' || !forms.loaded()) {
        return null;
      }
      const count = forms.waiting().length;
      if (count === 0 && !chosen) {
        return null;
      }
      return {
        id: FORMS_CHOICE,
        label: t(byScript('learnForms.entrySimplified', 'learnForms.entryTraditional')),
        note: t('learnForms.toLearn', { count }),
        script: otherScript(),
        title: t('learnForms.chooserTitle'),
      };
    },
  };
}
