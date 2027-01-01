// A grammar pattern's lesson, among the new words in Learn (docs/grammar.md):
// its page to read at one's own pace, then "Try it", a few of its sentences
// with the page a tap away and each answer explained. Nothing here is graded.
// At the end the pattern's card comes up in Review. The owner chose this from
// pictures, 2026-12-29.
//
// Learn says when a pattern's turn has come and what follows it: among the
// new words in learn.js (`next`), or one after another in grammarChoice.js
// (`ready`), for a learner who asks for them.

import {
  START_EXAMPLES,
  START_LEVELS,
  deckForPattern,
  glossesFor,
  isBelowStart,
  isPatternCard,
  knownFrom,
  levelIn,
  levelsFor,
  newPatternWord,
  nextPattern,
  sentencesToTry,
  startFrom,
  suggestedStart,
} from './grammar.js';
import { answerParts, askSentence, makeButton, mixedParagraph, paragraph, tappableFor } from './grammarCard.js';
import { loadPatterns } from './grammarLoader.js';
import { GRAMMAR_SHOWN, TOCFL_NEAR } from './grammarPage.js';
import { levelName } from './grammarText.js';
import { langFor } from './lang.js';
import { getSetting, setSetting } from './db.js';
import { t } from './text.js';

// Kept once the pop-up that explains grammar in Learn was closed.
const INTRODUCED = 'grammarIntroduced';

// elements: typeElement, lessonNote, skipLessonButton, cardFace, gradeRow
// settings, data, log, history, stopwatch: as in review.js
// pages:       { pageOf(pattern), open(pattern) }: a pattern's page as
//              elements, and opened over the screen (grammarPage.js)
// tappableText: as in review.js
// openSetting(): opens the setting that turns grammar in Learn off
// openStartSetting(): opens the one for the level grammar begins at
// words():     the words of the deck studied in Learn
// putUp(word): makes the pattern the one on the card
// clearFace(): the card's face emptied for a step
// showStrip(): Learn's top line, drawn again
// isLast():    whether it is the last of today's words
// onDone(word): the pattern was learned; its record as saved
// isLearning(): whether Learn is on screen, on new words
// showFirst(): "Show me the first page", with no page up yet or one of a
//              level below the one chosen
export function createGrammarLesson(
  { typeElement, lessonNote, skipLessonButton, cardFace, gradeRow },
  { settings, data, log, history, stopwatch, pages, tappableText, openSetting, openStartSetting, words: deckWords, putUp, clearFace, showStrip, isLast, onDone, isLearning, showFirst },
) {
  let patterns = [];
  // The lesson on screen: { pattern, word, cards, index }, index -1 while the
  // page is read, else the place of the sentence tried; `asked` if the learner
  // asked for this very pattern; null otherwise.
  let lesson = null;
  const dialog = document.getElementById('grammar-intro-dialog');

  const wanted = () => GRAMMAR_SHOWN && settings.grammarInLearn;

  function showButtons(...buttons) {
    gradeRow.replaceChildren(...buttons);
    gradeRow.classList.remove('two', 'choice', 'one');
    gradeRow.classList.add(buttons.length > 1 ? 'choice' : 'one');
    gradeRow.hidden = false;
  }

  // "Try it · 1 of 3", on the card: Learn's top line has the words' boxes in
  // the place of the kind of card.
  const stepLabel = () => paragraph('pattern-step', t('grammar.tryStep', { step: lesson.index + 1, steps: lesson.cards.length }));

  const mainButton = (text, onClick) => makeButton('primary', text, onClick);

  // "Look at the page", beside the main button; under the sentence where the
  // words to choose from are in its place.
  const pageButton = (className = '') => makeButton(className, t('grammar.lookAtPage'), () => pages.open(lesson.pattern));

  function showStep() {
    const { pattern, cards, index } = lesson;
    clearFace();
    const reading = index < 0;
    typeElement.textContent = reading ? t('grammar.newPattern') : t('grammar.tryStep', { step: index + 1, steps: cards.length });
    lessonNote.hidden = true;
    skipLessonButton.hidden = true;
    showStrip();
    if (reading) {
      cardFace.replaceChildren(
        ...pages.pageOf(pattern),
        // At the end of the page, where the learner knows what they skip.
        makeButton('link-button pattern-skip', t('grammar.skip'), () => finish(true)),
        ...(canBeginHigher(pattern) ? [makeButton('link-button pattern-skip pattern-start', t('grammar.tooEasy'), openStartSetting)] : []),
      );
      showButtons(mainButton(t('grammar.tryIt'), () => goTo(0)));
    } else {
      askOne(cards[index]);
    }
    // From the end of a long page back to the top of the next step.
    window.scrollTo(0, 0);
  }

  // "Too easy? Choose where grammar begins", while a higher level can be
  // chosen, and not on a page the learner asked for.
  const canBeginHigher = (pattern) => !lesson.asked && levelIn(pattern, levelsFor(settings)) < START_LEVELS.at(-1);

  function askOne(card) {
    const { script } = settings;
    const known = knownFrom(data.words(), data.cards());
    const glosses = glossesFor(card, known);
    const asked = askSentence(card, script, glosses, (answer) => {
      const last = lesson.index + 1 >= lesson.cards.length;
      const next = answer.right
        ? mainButton(last ? (isLast() ? t('review.done') : t('review.nextWord')) : t('grammar.nextSentence'), () => (last ? finish(false) : goTo(lesson.index + 1)))
        : mainButton(t('grammar.tryAgain'), () => showStep());
      cardFace.replaceChildren(stepLabel(), ...answerParts(card, script, glosses, answer, settings, tappableFor(lesson.pattern, tappableText)));
      showButtons(pageButton(), next);
      next.focus({ preventScroll: true });
    });
    const choosing = card.kind === 'choose';
    cardFace.replaceChildren(stepLabel(), ...asked.face, ...(choosing ? [pageButton('link-button')] : []));
    showButtons(...(choosing ? [] : [pageButton()]), ...asked.buttons);
  }

  function goTo(index) {
    lesson.index = index;
    showStep();
  }

  // The pattern is learned: its card starts in Review. known: "I know this",
  // the card answered Easy (markedKnown), as for a word. One tap at a time.
  let finishing = false;
  async function finish(known) {
    if (finishing || lesson === null) {
      return;
    }
    finishing = true;
    try {
      const took = stopwatch.stop();
      const { word } = lesson;
      let saved;
      if (known) {
        const entry = await log.saveKnown(log.known(word, data.cardList()));
        history.add(entry.reviews);
        data.keep({ added: [entry.word], cards: entry.cards });
        saved = entry.word;
      } else {
        saved = await log.learned(word, took);
        data.keep({ added: [saved] });
      }
      end();
      onDone(saved);
    } finally {
      finishing = false;
    }
  }

  function end() {
    if (lesson === null) {
      return;
    }
    lesson = null;
    cardFace.classList.remove('grammar');
  }

  // The first time: what this is, and the way to turn it off. Over the first
  // page, or as Learn opens once a pattern fits, whether or not the day's
  // words are done: with the goal reached, no page came up to say so (the
  // owner, 2026-12-29).
  //
  // introduced: it was up since the app started. That it was seen is saved
  // only as it closes, a moment after its button has brought up the first
  // page, which asks here again: without this it opened a second time.
  let introduced = false;
  async function introduce() {
    if (introduced || (await getSetting(INTRODUCED, false)) || introduced) {
      return;
    }
    if ((lesson !== null || isLearning()) && !document.querySelector('dialog[open]')) {
      introduced = true;
      showLevels();
      dialog.showModal();
    }
  }
  // "Where should grammar begin?": the levels, with some of their patterns,
  // the one suggested chosen (or the one in Settings, once changed there).
  const levels = document.getElementById('grammar-intro-levels');
  function showLevels() {
    const by = levelsFor(settings);
    const chosen = settings.grammarFrom === 'start' ? suggestedStart(patterns, by, known(deckWords())) : settings.grammarFrom;
    const values = ['start', ...START_LEVELS.map((level) => `${by} ${level}`)];
    if (!values.includes(chosen)) {
      values.push(chosen); // of the other list of levels
    }
    levels.replaceChildren(...values.map((value) => levelChoice(value, by, value === chosen)));
  }
  function levelChoice(value, by, checked) {
    const from = startFrom(value) ?? { by, level: 1 };
    const label = document.createElement('label');
    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = 'grammar-intro-from';
    radio.value = value;
    radio.checked = checked;
    const name = levelName(from.by, from.level);
    const examples = document.createElement('span');
    examples.className = 'soft';
    examples.lang = langFor(settings.script);
    examples.textContent = START_EXAMPLES[from.by][from.level].map((id) => patterns.find((pattern) => pattern.id === id).title[settings.script]).join(', ');
    const text = document.createElement('span');
    text.append(
      value === 'start' ? t('grammar.startBeginning') : from.by === 'tbcl' ? t('grammar.startNear', { level: name, near: t(TOCFL_NEAR[from.level]) }) : name,
      document.createElement('br'),
      examples,
    );
    label.append(radio, ' ', text);
    return label;
  }
  // The level chosen there counts however the pop-up is closed. quiet: Learn
  // is not started over for it, as the first page comes up next.
  function keepLevel(quiet) {
    const value = levels.querySelector('input:checked')?.value ?? settings.grammarFrom;
    if (value !== settings.grammarFrom) {
      settings.change('grammarFrom', value, { quiet });
    }
  }
  dialog.addEventListener('close', () => {
    setSetting(INTRODUCED, true);
    keepLevel(false);
  });
  document.getElementById('grammar-intro-start').addEventListener('click', () => {
    keepLevel(true);
    dialog.close();
    if (lesson === null || (!lesson.asked && isBelowStart(lesson.pattern, settings.grammarFrom))) {
      showFirst();
    }
  });
  document.getElementById('grammar-intro-setting').addEventListener('click', () => {
    keepLevel(false); // before Settings shows it
    dialog.close();
    openSetting();
  });

  // What nextPattern goes by.
  const known = (words) => ({ allWords: data.words(), words, cards: data.cards(), now: Date.now() });
  // The next pattern (nextPattern in grammar.js), or null.
  const following = (words, more) =>
    wanted() && patterns.length > 0 ? nextPattern(patterns, { ...known(words), from: settings.grammarFrom, ...more }) : null;

  return {
    // The patterns' texts, needed before `next` can say anything. Without
    // them (offline before they were ever saved) Learn has words only.
    async load() {
      if (wanted() && patterns.length === 0) {
        patterns = await loadPatterns().catch(() => []);
      }
    },
    // The pattern whose turn it is today, or null. words: those Learn works
    // with, of the deck studied.
    next: (words) => following(words),
    // The pattern that fits next, also with one learned today already.
    ready: (words) => following(words, { oneADay: false }),
    // Whether grammar in Learn is on.
    isOffered: wanted,
    // How many patterns there are (0 without their texts), and learned.
    counts: () => ({ total: patterns.length, learned: new Set(data.words().filter(isPatternCard).map((word) => word.pattern)).size }),
    // As Learn opens on new words: the pop-up, if a pattern fits.
    introduceIfReady(words) {
      if (following(words, { oneADay: false })) {
        introduce();
      }
    },
    isUp: () => lesson !== null,
    // Where the lesson is, as lesson.place() says it for a word (lesson.js).
    place: () => lesson && { steps: ['read', ...lesson.cards.map(() => 'try')], index: lesson.index + 1 },
    openPage: () => pages.open(lesson.pattern),

    // words: as for `next`, the deck the pattern goes into being theirs;
    // asked: the learner asked for this pattern on its page
    start(pattern, words, { asked = false } = {}) {
      const all = data.words();
      const word = newPatternWord(pattern, all, deckForPattern(words, settings.studyDeck), Date.now());
      lesson = { pattern, word, cards: sentencesToTry(pattern, knownFrom(all, data.cards())), index: -1, asked };
      putUp(word);
      stopwatch.start();
      showStep();
      introduce();
    },
    end,
  };
}

// "Missed three times": a line on the answer, and the page as the main button
// (Review; the owner, from pictures, 2026-12-29).
export const anotherLook = (script) => mixedParagraph('pattern-another-look', t('grammar.anotherLook'), script);
