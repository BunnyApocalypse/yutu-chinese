// The lesson for a new word.
//
// A word is taught before it is tested. In the Learn tab a word that is new
// altogether goes through the whole lesson: a look at the word, its tones,
// writing it stroke by stroke as each stroke is shown, writing over the
// bare outline, and then writing it from memory. Nothing in the Learn tab
// is graded (the owner, 2026-10-16): all of the word's cards then start in
// Review, where it is tested. Until that day the last step was the writing
// card itself, graded, so a word just learned had little in Review.
//
// In Review, a writing card that is new for a word not taught in the Learn
// tab (a word from before there was a Learn tab, or one to be written again
// in another script) gets the same lesson without the first look. There the
// last step is the writing card, graded.
//
// Out of review.js since 2026-12-27 (docs/cards.md). Learn (learn.js) says
// which word is taught and what follows; Review starts one on a new writing
// card. The word is the card up now (`card`), as for every kind of card.

import { judgeChar } from './session.js';
import { describeReading } from './tones.js';
import { fillReading } from './lang.js';
import { isSentence, sentenceWriting } from './sentences.js';
import { isRadical } from './radicals.js';
import { t } from './text.js';

const LESSON_NOTES = {
  // Kept short: each shares a line with "I know this word" and, in Learn,
  // "About", and a second line pushes the writing area down the screen
  // (tests/browser/areaSize.browser.js measures them in every language).
  meet: 'review.lessonMeet',
  // The same step in a lesson repeated, of a word already learned.
  meetAgain: 'review.lessonMeetAgain',
  tone: 'review.lessonTone',
  trace: 'review.lessonTrace',
  outline: 'review.lessonOutline',
  test: 'review.lessonTest',
  // The same step in the Learn tab, where it is practice.
  learnTest: 'review.lessonLearnTest',
  // A sentence's lesson (sentenceLessonSteps in session.js): its first
  // look, and reading it. Its word to fill in has the notes above.
  meetSentence: 'review.lessonMeetSentence',
  read: 'review.lessonRead',
};

// elements: those of the study area (review.js)
// flows:    { writing, tone, recall }, one for each kind of card
// settings, catalog, history, stopwatch: as in review.js
// card:     the card on screen and what draws it (cardUp in review.js)
// showWritingCard(): the last step in Review, the graded writing card
// showStrip(), hidePill(), isLastWord(): Learn's (learn.js)
// isTouched(): whether anything was tapped since the tab was opened
// onDone():  the last step is done
// onUnwritable(word): a step's word turned out to have no stroke data
export function createLesson(elements, { flows, settings, catalog, history, stopwatch, card, showWritingCard, showStrip, hidePill, isLastWord, isTouched, onDone, onUnwritable }) {
  const {
    typeElement, meaningElement, pinyinElement, pinyinButton, lessonNote, skipLessonButton, lessonNextButton,
    learnStrip, cardFace, toneButtonRow, writingRow, writingButtons, practiceAgainButton, cardAboutButton,
  } = elements;

  // The lesson in progress: { steps, index }, or null.
  let lesson = null;

  // "About this word" on the card (showCardAbout in review.js) is there in
  // Learn's lessons too, at every step (the owner, 2026-11-23,
  // from mockups: "About" beside "I know this word" was tapped by mistake
  // for it, the two moving between steps). True while a lesson in Learn
  // wants it; showStep sets it, end clears it.
  let aboutWanted = false;
  // Puts it in place for the step on screen: over the writing area's bottom
  // edge, or in the card's face. A face is built again within a step (a tone
  // card's next character, a sentence read and turned), which takes the link
  // out with the rest; the watcher below brings it back. Appended only when
  // not there already, as appending is itself a change the watcher sees.
  function placeAbout() {
    const shown = card.current();
    if (!aboutWanted || !shown) {
      return;
    }
    cardAboutButton.textContent = t(isSentence(shown.word) ? 'review.aboutSentence' : 'study.cardAboutButton');
    if (!writingRow.hidden) {
      if (cardAboutButton.parentNode !== writingRow) {
        writingRow.append(cardAboutButton);
      }
      cardAboutButton.hidden = false;
      return;
    }
    // A learning note on the face brings its own (the first look): the
    // card's is put away outside the face, so that its words are not part
    // of the face's text either.
    if (cardFace.querySelector('.face-tip-more')) {
      cardAboutButton.hidden = true;
      if (cardAboutButton.parentNode !== writingRow) {
        writingRow.append(cardAboutButton);
      }
      return;
    }
    if (cardAboutButton.parentNode !== cardFace) {
      cardFace.append(cardAboutButton);
    }
    cardAboutButton.hidden = false;
  }
  // MutationObserver: the browser calls it after the face's contents change,
  // or the face or writing row is shown or hidden.
  const aboutWatcher = new MutationObserver(placeAbout);
  aboutWatcher.observe(cardFace, { childList: true, attributes: true, attributeFilter: ['hidden'] });
  aboutWatcher.observe(writingRow, { attributes: true, attributeFilter: ['hidden'] });

  // In a lesson's writing steps, once the word is written, Clear, Show
  // outline and Animate are put away and only the way on stays ("Next step"
  // or "Done"), with "Practice again" under it, as in Review once answered
  // (roadmap item 1, draft of 2026-10-18). Writing it again brings them back.
  function putToolsAway(away) {
    writingButtons.classList.toggle('tools-away', away);
    practiceAgainButton.hidden = !away;
  }

  // With sound playing by itself, a word being learned is spoken whenever a
  // step of its lesson is finished: its tones given, the word written.
  function speakAfterStep() {
    if (settings.sound === 'auto') {
      card.speak();
    }
  }

  function end() {
    lesson = null;
    lessonNote.hidden = true;
    skipLessonButton.hidden = true;
    aboutWanted = false;
    cardAboutButton.hidden = true;
    lessonNextButton.hidden = true;
  }

  // Shows the lesson's current step. Returns false if the word turns out to
  // have no stroke data, so that it cannot be written at all.
  async function showStep() {
    const current = card.current();
    const { word } = current;
    const step = lesson.steps[lesson.index];
    // A lesson repeated is of a word already learned, not a new one (the
    // owner, 2026-10-18).
    const sentence = isSentence(word);
    const kind = t(
      current.repeating
        ? 'review.repeatLesson'
        : sentence
          ? 'review.newSentence'
          : isRadical(word)
            ? 'review.newRadical'
            : 'review.newWord',
    );
    typeElement.textContent = t('review.lessonStep', { kind, step: lesson.index + 1, steps: lesson.steps.length });
    // In Learn, today's words take its place (showStrip in learn.js).
    showStrip();
    if (step !== 'meet') {
      hidePill();
    }
    const note =
      step === 'test' && current.learning
        ? 'learnTest'
        : step === 'meet' && current.repeating
          ? 'meetAgain'
          : step === 'meet' && sentence
            ? 'meetSentence'
            : step;
    lessonNote.textContent = t(LESSON_NOTES[note]);
    lessonNote.hidden = false;
    // "I know this word" is offered at every step, but not in a lesson
    // repeated, which saves nothing. For a sentence, "I know this sentence".
    skipLessonButton.hidden = Boolean(current.repeating);
    skipLessonButton.textContent = t(sentence ? 'review.skipSentenceButton' : 'review.skipLessonButton');
    skipLessonButton.title = t(sentence ? 'review.skipThisSentencesLesson' : 'review.skipThisWordsLesson');
    // In Learn, "About this word" at the card's bottom left, at every step,
    // well away from "I know this word" (placeAbout; the owner,
    // 2026-11-23). Not in Review's lessons, whose last step is graded.
    // (Nor in a lesson repeated, opened from the page.)
    aboutWanted = current.learning && !current.repeating;
    // After this step's parts are shown or hidden, further down.
    queueMicrotask(placeAbout);
    // A tip beside it, the first time (tips.js).
    document.dispatchEvent(new CustomEvent('screen-shown', { detail: 'lesson' }));
    lessonNextButton.hidden = true;
    // A sentence read at its lesson's last step goes on as a word written
    // from memory does: "Next word", or "Done" at the end of today's words.
    const lastRead = step === 'read' && lesson.index === lesson.steps.length - 1 && current.learning;
    lessonNextButton.textContent = t(
      !lastRead ? 'study.lessonNextButton' : isLastWord() ? 'review.done' : 'review.nextWord',
    );
    card.stopFlows();
    card.hideGrades();
    // A word being learned can be heard at every step.
    card.offerListen(true);

    const script = card.scriptOf(word);
    // What a writing step writes: the word; for a sentence, its word to fill
    // in, with the sentence and its gap shown under its meaning, as on its
    // writing card in Review (showWritingCard).
    const asked = sentence ? sentenceWriting(word, script, 'word') : { text: word[script], prompt: null };
    // Above the card: the word's meaning, or the sentence's with its gap.
    const showLessonMeaning = () => {
      if (sentence) {
        card.showMeaning(word, asked.prompt, script);
      } else {
        meaningElement.classList.remove('with-sentence');
        meaningElement.textContent = word.definition;
        card.labelMeaning(word);
      }
    };
    if (step === 'test') {
      pinyinElement.hidden = true;
      card.showPartsFor('writing');
      if (!current.learning) {
        return showWritingCard();
      }
      showLessonMeaning();
      // In the Learn tab: from memory, as practice. The character is still
      // judged, so that writing it well turns it green, and starting again
      // clears the slate. Nothing is saved.
      return flows.writing.start(asked.text, {
        script,
        rawInput: settings.rawInput,
        hideMistakes: !settings.mistakeCount,
        hideOutline: true,
        freshRestart: true,
        // "Next word" while today's words go on (no stop between two words),
        // "Done" before the end of them.
        continueLabel: t(isLastWord() ? 'review.done' : 'review.nextWord'),
        judgeChar: (facts) => judgeChar({ ...facts, hintCountsAs: settings.hintCountsAs }),
        onCharStart: () => putToolsAway(false),
        onWordDone() {
          card.showPinyin();
          // The gap is filled in: the whole sentence is shown.
          if (asked.prompt) {
            card.showMeaning(word, word[script], script);
          }
          const chip = learnStrip.querySelector('.current');
          chip?.classList.remove('asking');
          chip?.removeAttribute('aria-label');
          putToolsAway(true);
          speakAfterStep();
        },
        onContinue: () => next(),
      });
    }

    if (step === 'meet') {
      // The word, its reading and its meaning, on the card's face. Above it
      // the meaning and the reading are there too, but invisible ("ghost"),
      // so that they take the same room as in the next steps and the card
      // sits exactly where the writing area will (the owner, 2026-10-31:
      // the card jumped down at step 2, by 75px on a 390×844 phone).
      pinyinButton.hidden = true;
      card.showPartsFor('meaning');
      showLessonMeaning();
      card.showPinyin();
      meaningElement.classList.add('ghost');
      pinyinElement.classList.add('ghost');
      const face = (className, text) => {
        const element = document.createElement('p');
        element.className = className;
        element.textContent = text;
        return element;
      };
      // A sentence is shown smaller than a word, so that it fits (as on its
      // meaning card, recallCard.js).
      const characters = face(Array.from(word[script]).length > 6 ? 'face-word long' : 'face-word', word[script]);
      // Tells the browser which regional font to use for the characters.
      characters.lang = script === 'traditional' ? 'zh-Hant-TW' : 'zh-Hans-CN';
      const described = describeReading(card.readingOf(word));
      const reading = (className, text) => {
        const element = face(className, '');
        fillReading(element, text);
        return element;
      };
      cardFace.replaceChildren(
        characters,
        reading('face-pinyin', described.main),
        ...(described.other ? [reading('face-hint', described.other)] : []),
        face('face-meaning', word.definition),
      );
      // The word's learning tip, so that every word's is seen once, as it is
      // met (cardTip.js).
      const lessonNow = lesson;
      const stillMeeting = () => lesson === lessonNow && lesson.steps[lesson.index] === 'meet';
      card.addPartOfSpeech(word, stillMeeting);
      card.addMeasureLine(word, script, stillMeeting);
      card.addTip(word, script, stillMeeting);
      lessonNextButton.hidden = false;
      // The word is spoken by itself only once something has been tapped
      // here: not on arriving at the tab, when a voice out of nowhere would
      // startle (and a browser may not allow sound yet anyway).
      if (settings.sound === 'auto' && isTouched()) {
        card.speak();
      }
      return true;
    }

    if (step === 'read') {
      // A sentence alone on its card, to read, as its meaning card in
      // Review; a tap shows its reading and meaning, the next goes on.
      // Practice: nothing is saved. Nothing above the card gives it away.
      pinyinButton.hidden = true;
      card.showPartsFor('meaning');
      meaningElement.textContent = '';
      pinyinElement.hidden = true;
      flows.recall.start({
        word,
        script,
        reading: card.readingOf(word),
        ask: 'meaning',
        onReveal() {
          lessonNextButton.hidden = false;
          speakAfterStep();
        },
        onContinue: () => next(),
      });
      return true;
    }

    // While it is being learned, the word's meaning and reading are in view.
    pinyinButton.hidden = true;
    card.showPinyin();
    if (step === 'tone') {
      showLessonMeaning();
      card.showPartsFor('tone');
      flows.tone.start({
        word,
        script,
        reading: card.readingOf(word),
        answers: catalog.toneAnswersOf(word),
        offerHelp: history.newToTones(),
        // Practice: nothing is saved, and the tone card comes by itself later.
        // Once answered, "Next step" takes the tone buttons' place, as the
        // grades do in Review: one row under the card (the owner, 2026-10-27).
        onDone() {
          toneButtonRow.hidden = true;
          lessonNextButton.hidden = false;
          speakAfterStep();
        },
        onContinue: () => next(),
      });
      return true;
    }
    card.showPartsFor('writing');
    showLessonMeaning();
    return flows.writing.start(asked.text, {
      script,
      rawInput: settings.rawInput,
      hideMistakes: !settings.mistakeCount,
      showOutline: true,
      demoStrokes: step === 'trace',
      // The character is on screen in these steps, so the slots can show it.
      showCharacters: step === 'trace' || step === 'outline',
      // Practice: starting again clears the mistakes.
      freshRestart: true,
      continueLabel: t('study.lessonNextButton'),
      onCharStart: () => putToolsAway(false),
      // The word is heard each time a step of its lesson is finished.
      onWordDone() {
        putToolsAway(true);
        speakAfterStep();
      },
      onContinue: () => next(),
    });
  }

  async function next() {
    const shown = card.current();
    // Each step of a lesson counts up to the limit of its own (timing.js).
    stopwatch.lap();
    if (lesson.index + 1 >= lesson.steps.length) {
      // In Learn, or a lesson repeated. (In Review it ends when the writing
      // card, its last step, is graded.)
      await onDone();
      return;
    }
    lesson.index += 1;
    if ((await showStep()) === false && card.current() === shown) {
      onUnwritable(shown.word);
    }
  }

  return {
    isOn: () => lesson !== null,
    // { steps, index }, for the strip and to come back to (Undo in Learn).
    place: () => lesson,

    // Begins the lesson of the word on the card, at a step of it. As showStep.
    start(steps, index = 0) {
      lesson = { steps, index };
      return showStep();
    },
    next,
    end,

    // A tap on the card's face: at a new word's first look it does the same
    // as "Next step". (On the other steps the face belongs to the tone card or
    // is out of sight; those flows listen for their own taps.)
    tapped() {
      if (lesson && lesson.steps[lesson.index] === 'meet' && !lessonNextButton.hidden) {
        next();
      }
    },
  };
}
