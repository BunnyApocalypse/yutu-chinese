// Learning new words: the Learn tab.
//
// A word added to the app waits until it is learned here; only then do its
// cards come up in Review. Learn takes the waiting words one at a time, in
// the order of the queue, and teaches each with a lesson. The
// "new words per day" setting is a goal, shown as progress; one can go on
// past it.
//
// Out of review.js since 2026-12-27 (docs/cards.md): which words, the sitting
// with its strip, pill and summary, and a lesson repeated. The steps of a
// lesson are in lesson.js; the forms in the other script, which Learn can
// teach in place of words, in formsLesson.js.

import { deckWithInside } from './decks.js';
import { planSession, nextToLearn, heldForGapWord, CARD_TYPES, startOfStudyDay } from './session.js';
import { describeReading } from './tones.js';
import { scriptFor } from './words.js';
import { fillMixed, fillReading, langFor } from './lang.js';
import { isSentence, learnedWhenAdded, shortForm } from './sentences.js';
import { nextInLearn } from './nextScreen.js';
import { endHeading, endLine, stripBox, stripBoxes } from './studyScreen.js';
import { t } from './text.js';

// elements: countsElement, learnStrip, learnedPill (review.js)
// screen, settings, catalog, data, history, log, stopwatch: as in review.js
// lesson:    the steps of a word's lesson (lesson.js)
// grammar:   a grammar pattern's lesson, one a day among the words
//            (grammarLesson.js)
// card:      the card on screen and what draws it (cardUp in review.js)
// isOpen():  whether Learn is on screen
// words():   the words of the deck studied; studyDeck(): that deck, or null
// goal():    how many new words a day
// addingButtons(main): "Add words" and what goes with it (for screen.end)
// streakLines(now): the streak at an end
// showEnd(what): shows an end with no card up (what: as screen.end)
// noStrokeData(word): the word on the card can't be written
// openAbout(), showWord(word): the page of the word on the card, of another
// goOn():    works out what is next (showNext)
// noteStreak(): today may start to count for the streak
// setAtEnd(on): whether the end of today's words is on screen
export function createLearn(
  { countsElement, learnStrip, learnedPill },
  { screen, settings, catalog, data, history, log, stopwatch, lesson, grammar, card, isOpen, words, studyDeck, goal, addingButtons, streakLines, showEnd, noStrokeData, openAbout, showWord, goOn, noteStreak, setAtEnd },
) {
  // The word just learned, for the pill over the next word; null otherwise.
  let justLearned = null;

  // ---- Today's words in Learn ----
  //
  // The owner, 2026-10-31, from mockups (option C of the review of the
  // Learn flow): today's words are one sitting. A word's lesson ends with
  // "Next word", and the next word's first look comes at once, with a pill
  // saying the word before is learned; there is no screen between two words.
  // The top line shows today's words (showStrip). At the day's goal (or
  // when no word is left) a summary lists them, with "Review them now" and
  // "Learn 5 more" (showSummary).

  // The sitting: how many words it has (`size`), the IDs of those learned so
  // far, in order, and the grammar pattern that comes up among them, if one
  // does (`pattern`, once `patternAt` of them are learned). Made when Learn
  // opens (show), again at "Learn 5 more"; null until then.
  let batch = null;
  // The pattern to have on screen again once a setting has changed while a
  // page was up (goalChanged): that page, or the first of the level chosen.
  let pageAgain = null;
  // The batch with a pattern before the words left.
  const withPatternNow = (pattern) => ({ ...batch, size: Math.max(batch.size, batch.ids.length + 1), pattern, patternAt: 0 });
  // How many more "Learn 5 more" offers when the goal is 0.
  const LEARN_MORE_WITHOUT_GOAL = 5;
  // How long the pill stays, in milliseconds.
  const LEARNED_PILL_MS = 3000;
  // How long "marked as known · Undo" stays: long enough to see a tap went
  // to the wrong button and take it back.
  const UNDO_PILL_MS = 6000;

  // "I know this word" tapped in Learn and not saved yet, while the pill
  // offers Undo (the owner, 2026-11-23: it was tapped by mistake for
  // "About"): { known, word, steps, index }, what markedKnown gave, the word
  // as it was, and the lesson's steps and the step it was at; null
  // otherwise. Held back rather than saved and then deleted, as reviews
  // are never deleted.
  let pendingKnown = null;

  // The sitting on opening Learn: the words already learned today, then as
  // many as the goal still asks for (or as are left to learn).
  function firstBatch(learnedToday, waiting, todaysGoal) {
    const dayStart = startOfStudyDay(Date.now());
    const today = words()
      .filter((word) => !learnedWhenAdded(word) && word.learnedAt >= dayStart)
      .sort((a, b) => a.learnedAt - b.learnedAt);
    const pattern = grammar.next(learnWords());
    const left = Math.min(Math.max(0, todaysGoal - learnedToday), waiting + (pattern ? 1 : 0));
    return {
      size: today.length + left,
      ids: today.map((word) => word.id),
      first: true,
      ...(left > 0 && patternAmong(pattern, today.length + left)),
    };
  }

  // A pattern's place in a sitting of `size`: after two of its words, at once
  // if as many were learned before, or as its last.
  const WORDS_BEFORE_PATTERN = 2;
  const patternAmong = (pattern, size) => pattern && { pattern, patternAt: Math.min(WORDS_BEFORE_PATTERN, size - 1) };

  // Words left to learn, the sitting's pattern among them.
  const left = (waiting) => waiting + (batch?.pattern ? 1 : 0);

  // How many words "Learn 5 more" offers.
  function moreToLearn(waiting) {
    return Math.min(goal() || LEARN_MORE_WITHOUT_GOAL, waiting);
  }

  // True if the word on screen is the last of the sitting: its lesson ends
  // with "Done" rather than "Next word".
  function isLastOfBatch() {
    if (!batch || !card.current()?.learning) {
      return true;
    }
    return batch.ids.length + 1 >= batch.size || left(learnCounts().waiting) <= 1;
  }

  // The words of the sitting learned so far.
  function batchWords() {
    return batch ? batch.ids.map((id) => data.words().find((word) => word.id === id)).filter(Boolean) : [];
  }

  // The top line in Learn: today's words in small boxes, learned (green),
  // the one on screen (edged, with a bar of the lesson's steps under it) and
  // those to come (empty). It takes the place of "New word · step 2 of 5",
  // which is kept for screen readers. The current word's characters are
  // left out while it is written from memory (the owner, 2026-10-31: they
  // would give the answer away); its box keeps its width. Three looks, the
  // first that fits the width (data-look, style.css): "words", every word;
  // "squares", only the current word written, the others small squares (a
  // goal of 10, or long words); "count", "12/20" beside the current word.
  // Not in Review, nor in a lesson repeated. A tap on a word opens its page
  // (the owner, 2026-11-06): the learned ones in the "words" look only,
  // where they are big enough to tap; the current one always.
  function showStrip() {
    const current = card.current();
    const place = grammar.place() ?? lesson.place();
    if (!(batch && place && current?.learning && isOpen())) {
      screen.strip(null);
      return;
    }
    const box = (kind, word) => {
      const script = scriptFor(word, settings);
      // A sentence by its first characters (shortForm).
      const chip = stripBox(kind, { tag: 'button', text: shortForm(word, script), lang: langFor(script) });
      chip.title = t('review.aboutThisWord');
      chip.addEventListener('click', () => (kind !== 'current' ? showWord(word) : grammar.isUp() ? grammar.openPage() : openAbout()));
      return chip;
    };
    const now = box('current', current.word);
    const asking = place.steps[place.index] === 'test';
    now.classList.toggle('asking', asking);
    // Its characters hidden, it is named for screen readers by what it does.
    if (asking) {
      now.setAttribute('aria-label', t('review.aboutThisWord'));
    }
    const done = batch.ids.length;
    const size = Math.max(batch.size, done + 1);
    const look = screen.strip({
      label: t('review.todaysWords', { learned: done, size }),
      boxes: stripBoxes({
        learned: batchWords().map((word) => box('learned', word)),
        done,
        current: now,
        size,
        step: place.index,
        steps: place.steps.length,
      }),
    });
    // As small squares, the learned words are too small to tap: plain boxes.
    if (look !== 'words') {
      for (const chip of learnStrip.querySelectorAll('button.learned')) {
        const plain = document.createElement('span');
        plain.className = chip.className;
        plain.append(...chip.childNodes);
        chip.replaceWith(plain);
      }
    }
  }

  // The pill over the next word's first look: "✓ 我們 learned · 2 of 5". It
  // floats under the top line, over the meaning and reading kept invisible
  // there (showStep in lesson.js), so nothing moves; gone after a few seconds
  // or at the next step.
  let pillTimer = 0;
  function showLearnedPill(word) {
    if (!word || !batch) {
      hideLearnedPill();
      return;
    }
    clearTimeout(pillTimer);
    const script = scriptFor(word, settings);
    const text = document.createElement('span');
    fillMixed(
      text,
      t('review.learnedPill', {
        word: shortForm(word, script),
        learned: batch.ids.length,
        size: Math.max(batch.size, batch.ids.length),
      }),
      script,
    );
    const tick = document.createElement('span');
    tick.className = 'pill-tick';
    tick.setAttribute('aria-hidden', 'true');
    tick.textContent = '✓ ';
    learnedPill.replaceChildren(tick, text);
    learnedPill.hidden = false;
    pillTimer = setTimeout(hideLearnedPill, LEARNED_PILL_MS);
  }

  // The pill after "I know this word" in Learn: "✓ 我們 marked as known ·
  // Undo", in the same place, over the next word's first look. Gone after
  // UNDO_PILL_MS or at the next step, as the other.
  function showUndoPill(word) {
    clearTimeout(pillTimer);
    const script = scriptFor(word, settings);
    const text = document.createElement('span');
    fillMixed(text, t('review.knownPill', { word: shortForm(word, script) }), script);
    const tick = document.createElement('span');
    tick.className = 'pill-tick';
    tick.setAttribute('aria-hidden', 'true');
    tick.textContent = '✓ ';
    const undo = document.createElement('button');
    undo.type = 'button';
    undo.className = 'pill-undo';
    undo.textContent = t('review.undoKnown');
    undo.addEventListener('click', undoKnown);
    learnedPill.replaceChildren(tick, text, undo);
    learnedPill.hidden = false;
    pillTimer = setTimeout(hideLearnedPill, UNDO_PILL_MS);
  }

  // The pill going away, however it goes, makes "I know this word" final.
  function hideLearnedPill() {
    clearTimeout(pillTimer);
    learnedPill.hidden = true;
    commitKnown();
  }

  // Saves "I know this word" held back for Undo, if there is one.
  function commitKnown() {
    const pending = pendingKnown;
    if (!pending) {
      return Promise.resolve();
    }
    pendingKnown = null;
    // Saved some other way than by the pill going (leaving the app, the
    // words read in again): Undo is gone too.
    if (!learnedPill.hidden && learnedPill.querySelector('.pill-undo')) {
      clearTimeout(pillTimer);
      learnedPill.hidden = true;
    }
    return log.saveKnown(pending.known).then((saved) => {
      history.add(saved.reviews);
      // The word held is the one saved, unless it has changed since.
      if (data.words().some((entry) => entry === pending.known.word)) {
        data.keep({ words: [saved.word] });
      }
    });
  }

  // Leaving the app may be the end of it: the choice is saved at once.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      commitKnown();
    }
  });

  // Undo: the word is as it was, and its lesson comes back at the step it
  // was at; the word that had come up next waits for its turn again.
  // Nothing was saved, so nothing is taken out of the database.
  async function undoKnown() {
    const pending = pendingKnown;
    if (!pending || !isOpen()) {
      return;
    }
    pendingKnown = null;
    clearTimeout(pillTimer);
    learnedPill.hidden = true;
    const { known, word } = pending;
    data.keep({ words: [word], goneCardIds: known.cards.map((card) => card.id) });
    // The next word is put away unlearned; its time is not kept.
    stopwatch.stop();
    card.stopFlows();
    lesson.end();
    grammar.end();
    const { learnedToday, waiting } = learnCounts();
    countsElement.textContent = t('review.learnCounts', { learned: learnedToday, goal: goal(), waiting });
    setAtEnd(false);
    if (!(await teach(word, { steps: pending.steps, index: pending.index }))) {
      startNextWord();
    }
  }

  // The end of today's words: the goal reached, or no word left to learn.
  // The words of the sitting (a tap opens a word's page), the streak, and
  // "Review them now" (the main button: their cards are in Review now; the
  // owner, 2026-10-31) and "Learn 5 more". No "Done for today": the way
  // back is in the top bar (the owner).
  function showSummary(learnedToday, waiting, todaysGoal) {
    const goalReached = todaysGoal > 0 && learnedToday >= todaysGoal;
    const parts = [endHeading(t(goalReached ? 'review.summaryGoal' : 'review.summaryAllLearned'))];
    if (goalReached && waiting === 0) {
      parts.push(endLine(t('review.noMoreWaiting')));
    }
    const list = document.createElement('ul');
    list.className = 'learned-list';
    for (const word of batchWords()) {
      const script = scriptFor(word, settings);
      const button = document.createElement('button');
      button.type = 'button';
      // A sentence on a line of its own, its meaning under it, without its
      // reading (too long for the row; style.css).
      const sentence = isSentence(word);
      button.className = sentence ? 'learned-word sentence' : 'learned-word';
      const characters = document.createElement('span');
      characters.className = 'learned-characters';
      characters.lang = langFor(script);
      characters.textContent = word[script];
      const reading = document.createElement('span');
      reading.className = 'learned-reading';
      fillReading(reading, describeReading(card.readingOf(word)).main);
      const meaning = document.createElement('span');
      meaning.className = 'learned-meaning';
      card.fillWithoutChinese(meaning, word);
      button.append(characters, ...(sentence ? [] : [reading]), meaning);
      button.addEventListener('click', () => showWord(word));
      const item = document.createElement('li');
      item.append(button);
      list.append(item);
    }
    parts.push(list);
    parts.push(...streakLines(Date.now()));
    parts.push(endLine(t('review.summaryCards'), 'done-next'));
    showLearnEnd({
      message: parts,
      summary: true,
      buttons: {
        reviewNow: t('review.reviewNow'),
        learnNext: waiting > 0 && { text: t('review.learnMore', { count: moreToLearn(waiting) }), main: false },
        // "Add words" when none is left, beside the main button.
        ...(waiting === 0 && addingButtons(false)),
      },
    });
    // The moment for the message about long-term storage (storageMessage.js).
    document.dispatchEvent(new CustomEvent('screen-shown', { detail: 'learned' }));
  }

  // The word on screen has been through its lesson: mark it as learned. One
  // tap at a time: a second before the first is saved counted the word twice
  // among today's words (2026-12-27).
  let finishing = false;
  async function finishLearning() {
    if (finishing) {
      return;
    }
    finishing = true;
    try {
      await saveLearned();
    } finally {
      finishing = false;
    }
  }

  async function saveLearned() {
    // How long the lesson took, in milliseconds (timing.js).
    const learnDuration = stopwatch.stop();
    const learned = await log.learned(card.current().word, learnDuration);
    data.keep({ words: [learned] });
    justLearned = learned;
    batch?.ids.push(learned.id);
    goOn();
    noteStreak();
    // main.js may add the word's example sentence (the setting
    // addExampleSentences), to the deck studied if the word is in it. (Not
    // for a sentence learned.)
    if (!isSentence(learned)) {
      document.dispatchEvent(
        new CustomEvent('word-learned', { detail: { word: learned, deckId: deckForSentence(learned) } }),
      );
    }
  }

  // The deck a sentence for `word` goes into: the first of its decks within
  // the deck studied, else its first deck; null if it is in none.
  function deckForSentence(word) {
    const own = word.decks || [];
    const deck = studyDeck();
    const inside = deck ? deckWithInside(data.decks(), deck.id) : new Set();
    return own.find((deckId) => inside.has(deckId)) ?? own[0] ?? null;
  }

  // The words Learn works with: those of the deck studied, a sentence among
  // them as one word (the owner, 2026-11-22), except a sentence that was
  // ready for Review as it was added (learnedWhenAdded), which was never
  // here and is not one of the day's words, and a sentence waiting for the
  // word in its gap to be learned first (heldForGapWord).
  function learnWords() {
    const all = words();
    const held = heldForGapWord(all, data.cards());
    return all.filter((word) => !learnedWhenAdded(word) && !held.has(word.id));
  }

  function learnCounts() {
    const plan = planSession(learnWords(), data.cards(), Date.now(), {
      newWordsPerDay: goal(),
      // Every kind: hasCardType says which are switched on, since
      // sentences have settings of their own.
      enabledTypes: CARD_TYPES,
      catalog: { hasCardType: catalog.hasCardType, scriptOf: catalog.scriptOf },
    });
    return { learnedToday: plan.learnedToday, waiting: plan.waitingCount };
  }

  // An end in Learn (what: as screen.end).
  function showLearnEnd(what) {
    hideLearnedPill();
    return showEnd(what);
  }

  async function startNextWord() {
    const learned = justLearned;
    justLearned = null;
    const word = nextToLearn(learnWords(), data.cards());
    if (batch?.pattern && (batch.ids.length >= batch.patternAt || !word)) {
      showLearnedPill(learned);
      grammar.start(batch.pattern, learnWords());
      return;
    }
    if (!word) {
      show();
      return;
    }
    showLearnedPill(learned);
    if (!(await teach(word))) {
      // No stroke data after all: the lesson starts again without writing.
      startNextWord();
    }
  }

  // Puts a word up for its lesson, from a step of it on. False if it turns out
  // to have no stroke data, so that its lesson has to be made without writing.
  // (Not if another card came up meanwhile.)
  async function teach(word, { steps = null, index = 0, repeating = false } = {}) {
    const shown = { word, type: 'writing', card: null, learning: true, ...(repeating && { repeating }) };
    card.putUp(shown);
    if (!repeating) {
      stopwatch.start();
    }
    const started = await lesson.start(steps ?? catalog.lessonStepsFor(word, { newWord: true, script: card.scriptOf(word) }), index);
    if (started === false && card.current() === shown) {
      noStrokeData(word);
      return false;
    }
    return true;
  }

  // ---- Repeating a word's lesson ----
  //
  // "Repeat lesson" on the page of a word already learned (tester 2's R6,
  // 2026-10-17: a learner wanting more guided rounds before feeling at ease;
  // the owner, 2026-10-18): the lesson of the Learn tab for that word alone,
  // as practice. Nothing is saved: no review, no learnedAt, the schedule as
  // it was, and no "I know this word", which would grade the word's cards.
  // At the end, "Repeat lesson" again; the way back to the word's page is in
  // the top bar and beside it (main.js).

  // The word whose lesson is repeated, while Review is in its mode 'lesson'.
  let repeatedWord = null;

  async function startRepeat() {
    const word = data.words().find((entry) => entry.id === repeatedWord.id) || repeatedWord;
    if (!(await teach(word, { repeating: true }))) {
      startRepeat(); // without writing
    }
  }

  function showRepeatDone() {
    showLearnEnd({ message: t('review.lessonDone'), buttons: { learnNext: t('review.repeatLesson'), lessonBack: true } });
  }

  // What the Learn tab shows: the next word's lesson or, at the end of
  // today's words and when there is nothing to learn, the summary or a
  // message.
  function show() {
    const { learnedToday, waiting } = learnCounts();
    const todaysGoal = goal();
    countsElement.textContent = t('review.learnCounts', { learned: learnedToday, goal: todaysGoal, waiting });
    if (!batch) {
      batch = firstBatch(learnedToday, waiting, todaysGoal);
    }
    if (pageAgain) {
      batch = withPatternNow(pageAgain);
      pageAgain = null;
    }
    const next = nextInLearn({
      size: batch.size,
      learned: batch.ids.length,
      waiting: left(waiting),
      words: data.words().length,
      inDeck: Boolean(studyDeck()),
    });
    // The end of today's words: a moment for the streak screen.
    setAtEnd(next !== 'word');
    if (next === 'word') {
      startNextWord();
    } else if (next === 'summary') {
      showSummary(learnedToday, waiting, todaysGoal);
    } else if (next === 'goalReached') {
      showLearnEnd({
        message: t('review.goalReached', { learned: learnedToday, goal: todaysGoal }),
        buttons: { learnNext: t('review.learnMore', { count: moreToLearn(waiting) }) },
      });
    } else if (next === 'noneInDeck') {
      showLearnEnd({ message: t('review.noneWaitingInDeck') });
    } else {
      showLearnEnd({ message: t(next === 'noWords' ? 'review.noWordsYet' : 'review.noneWaiting'), buttons: addingButtons() });
    }
  }

  return {
    show,
    showStrip,
    hidePill: hideLearnedPill,
    commitKnown,
    isLastWord: isLastOfBatch,
    // An end in Learn, of words or of forms.
    showEnd: showLearnEnd,
    // How many words wait to be learned.
    waiting: () => learnCounts().waiting,

    // Learn, or a lesson repeated (`word`), is being opened, or left: today's
    // words start afresh.
    reset(word = null) {
      repeatedWord = word;
      justLearned = null;
      batch = null;
      pageAgain = null;
    },
    // Another deck: its words are another sitting.
    newSitting() {
      batch = null;
    },
    // The goal may have changed: today's first words are worked out again
    // ("Learn 5 more" stays as many as it said). So may the level grammar
    // begins at: a page on screen gives way to the first of that level.
    goalChanged() {
      if (!batch) {
        return;
      }
      pageAgain = batch.pattern && grammar.isUp() ? grammar.ready(learnWords()) : null;
      if (batch.first) {
        batch = null;
      } else if (batch.pattern) {
        const pattern = grammar.next(learnWords());
        batch = { ...batch, pattern, size: batch.size - (pattern ? 0 : 1) };
      }
    },

    // "Learn 5 more", another sitting of that many.
    more() {
      const size = moreToLearn(learnCounts().waiting);
      batch = { size, ids: [], ...(size > 0 && patternAmong(grammar.next(learnWords()), size)) };
      startNextWord();
    },
    repeat: startRepeat,

    // A grammar pattern now, before the words left (the pop-up about grammar,
    // grammarLesson.js): the word on screen waits for its turn again.
    patternNow(pattern) {
      if (!batch) {
        return;
      }
      stopwatch.stop();
      card.stopFlows();
      lesson.end();
      setAtEnd(false);
      batch = withPatternNow(pattern);
      startNextWord();
    },

    // The sitting's grammar pattern is learned (grammarLesson.js).
    patternDone(word) {
      if (batch) {
        batch.pattern = null;
        batch.ids.push(word.id);
      }
      justLearned = word;
      goOn();
      noteStreak();
    },

    // The word's lesson is done.
    async lessonDone() {
      if (card.current().repeating) {
        lesson.end();
        card.stopFlows();
        showRepeatDone();
        return;
      }
      await finishLearning();
    },

    // "I know this word": it can be taken back for a moment ("Undo" on the
    // pill), and is saved only once the pill goes away (commitKnown).
    known() {
      const { word } = card.current();
      const { steps, index } = lesson.place();
      const known = log.known(word, data.cardList());
      // One skipped before is final now.
      commitKnown();
      // Held before it is saved: Undo takes it back (undoKnown).
      data.keep({ words: [known.word], cards: known.cards });
      card.stopFlows();
      lesson.end();
      justLearned = null;
      show();
      // Only now: bringing the next word up hides the pill there was, and
      // the pill going away is what saves (hideLearnedPill).
      pendingKnown = { known, word, steps, index };
      showUndoPill(word);
    },

    // Leaves words not in `present` (a Set of word IDs) out of the sitting.
    // Returns how many it lost.
    keepOnly(present) {
      const before = batch?.ids.length ?? 0;
      if (batch) {
        batch.ids = batch.ids.filter((id) => present.has(id));
      }
      return before - (batch?.ids.length ?? 0);
    },
    // The summary drawn again without `gone` words. The sitting shrinks by as
    // many, so the summary stays a summary rather than starting a word to make
    // up the number.
    showWithout(gone) {
      batch.size = Math.max(0, batch.size - gone);
      show();
    },
  };
}
