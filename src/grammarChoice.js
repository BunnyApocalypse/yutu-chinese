// "Grammar" in Learn's deck chooser: grammar patterns one after another, for
// a learner who asks for them, and one pattern alone, from "Learn this
// pattern" on its page. By itself Learn brings up at most one a day, among
// the new words (learn.js); that limit is not for those asked for here. The
// owner, 2026-12-29. See docs/grammar.md.
//
// The lesson is the same (grammarLesson.js); this says which pattern comes
// and what follows it.

import { fillMixed } from './lang.js';
import { endHeading, endLine } from './studyScreen.js';
import { t } from './text.js';

// The entry's ID in the deck chooser (no deck has it: deck IDs are random).
export const GRAMMAR_CHOICE = '#grammar';

// countsElement: the line of counts above the card (review.js)
// settings:  the current settings
// lesson:    a pattern's lesson (grammarLesson.js)
// words():   the words of the deck chosen in Learn
// isOpen():  whether Learn is on screen
// showEnd(what): shows an end with no card up (what: as screen.end)
// setAtEnd(on): whether the end of a lesson is on screen
// goOn():    works out what is next (showNext)
// noteStreak(): today may start to count for the streak
export function createGrammarChoice({ countsElement }, { settings, lesson, words, isOpen, showEnd, setAtEnd, goOn, noteStreak }) {
  // True while Learn shows grammar, until a deck is chosen or Learn is left.
  let chosen = false;
  // The pattern asked for on its page, or null for the next that fits.
  let asked = null;
  // The pattern just learned (its word), while the end of its lesson shows.
  let learned = null;

  function choose(on, pattern = null) {
    chosen = on;
    asked = pattern;
    learned = null;
  }

  // What Learn shows on grammar: a pattern's lesson, or the end of one, or
  // that none fits.
  async function show() {
    countsElement.textContent = '';
    await lesson.load();
    if (!isOpen() || !chosen || lesson.isUp()) {
      return;
    }
    setAtEnd(learned !== null);
    if (learned) {
      showLearned();
      return;
    }
    const pattern = asked ?? lesson.ready(words());
    if (pattern) {
      lesson.start(pattern, words(), { asked: asked !== null });
    } else {
      showEnd({ message: noneReady(), buttons: { grammarList: true } });
    }
  }

  // Why there is no pattern to learn now.
  function noneReady() {
    const { total, learned: count } = lesson.counts();
    return t(total === 0 ? 'grammar.notLoaded' : count >= total ? 'grammar.allLearned' : 'grammar.noneFits');
  }

  function showLearned() {
    const heading = endHeading('');
    fillMixed(heading, t('grammar.patternLearned', { title: learned[settings.script] }), settings.script);
    // (With grammar in Learn off, only the pattern asked for.)
    const another = lesson.isOffered() && lesson.ready(words()) !== null;
    showEnd({
      message: [heading, endLine(t('grammar.cardInReview')), ...(lesson.isOffered() && !another ? [endLine(noneReady())] : [])],
      buttons: {
        reviewNow: t('grammar.reviewItNow'),
        learnNext: another && { text: t('grammar.learnAnother'), main: false },
      },
    });
  }

  return {
    isChosen: () => chosen,
    // Chooses grammar, or leaves it. pattern: the one asked for, if one was.
    choose,
    show,
    // "Learn another pattern".
    more() {
      choose(true);
      goOn();
    },
    // The pattern on screen was learned; its record as saved.
    done(word) {
      asked = null;
      learned = word;
      goOn();
      noteStreak();
    },
    // Grammar in Learn turned off meanwhile: back to words, unless a pattern
    // was asked for on its page.
    leaveIfOff() {
      if (chosen && !lesson.isOffered() && !asked && !learned) {
        choose(false);
      }
    },
    // The chooser's entry (deckChooser.js): always there while grammar in
    // Learn is on, so that it can be found before a pattern fits; or null.
    chooserEntry() {
      return lesson.isOffered() || chosen ? { id: GRAMMAR_CHOICE, label: t('grammar.title'), title: t('learnForms.chooserTitle') } : null;
    },
    // Whether there is something to choose it for.
    isWaiting: () => chosen || (lesson.isOffered() && lesson.ready(words()) !== null),
    // Its note, worked out only as the chooser opens.
    note: () => (lesson.isOffered() ? t(lesson.ready(words()) ? 'grammar.pageReady' : 'grammar.noPageReady') : ''),
  };
}
