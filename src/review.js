// Review mode: picks the card that is due, shows it, asks for a grade and
// saves the result.
//
// A word can have four kinds of card (see CARD_TYPES in session.js). Each kind
// is shown by its own piece of code:
//   writing          wordFlow.js
//   tone             toneFlow.js
//   meaning, pinyin  recallCard.js
// What they share lives here: choosing the next card, the grade buttons, and
// saving.

import {
  putAll,
  saveReview,
  saveKnown,
  startCardsOver,
  randomId,
  getReviewsOfWord,
} from './db.js';
import { createCardLeechHelp } from './cardLeechHelp.js';
import { gradeOptions, gradeButtons, gradeFor, AGAIN, GOOD } from './scheduler.js';
import { deckWithInside, isInDecks, dailyGoal, startingLevel } from './decks.js';
import { createDeckChooser } from './deckChooser.js';
import {
  planSession,
  suggestGrade,
  suggestToneGrade,
  judgeChar,
  formatInterval,
  CARD_TYPES,
} from './session.js';
import { describeReading } from './tones.js';
import { scriptFor, scriptFlagFor } from './words.js';
import { changedFields } from './wordRecord.js';
import { fillMixed, fillReading, langFor, fillWithoutChinese as fillMeaning } from './lang.js';
import { readingStyle } from './readingStyle.js';
import { loadPartsOfSpeech, partsOfSpeechLoaded, partOfSpeechLabel } from './partOfSpeechLabel.js';

// The button that shows the reading on a writing card, named by how readings
// are shown (readingStyle.js).
const PINYIN_BUTTON = {
  pinyin: 'review.pinyinButton',
  zhuyin: 'review.zhuyinButton',
  zhuyinPinyin: 'review.readingButton',
  pinyinZhuyin: 'review.readingButton',
};
import { sameWrongTones, lapsesOf } from './leeches.js';
import { speak, hasSentenceRecording } from './speech.js';
import { createStudyLog } from './studyLog.js';
import { ask } from './confirm.js';
import { isSentence, sentenceWriting } from './sentences.js';
import { isRadical } from './radicals.js';
import { glossesFor, isPatternCard, knownFrom, missedLately, plain, sentenceToAsk } from './grammar.js';
import { loadPatterns } from './grammarLoader.js';
import { answerParts, askSentence, makeButton, tappableFor } from './grammarCard.js';
import { anotherLook, createGrammarLesson } from './grammarLesson.js';
import { faceArrow, BACK } from './faceArrow.js';
import { cardTip } from './cardTip.js';
import { streakLine, studyDayKey } from './streak.js';
import { createStopwatch } from './timing.js';
import { createLookBack } from './lookBack.js';
import { createLesson } from './lesson.js';
import { createLearn } from './learn.js';
import { t, formatDateTime } from './text.js';
import { answerTip, formsContext } from './formsFlow.js';
import { createFormsLesson, FORMS_CHOICE } from './formsLesson.js';
import { createGrammarChoice, GRAMMAR_CHOICE } from './grammarChoice.js';
import { createPracticeRound } from './practiceRound.js';
import { nextInReview } from './nextScreen.js';
import { createStudyScreen, endHeading, endLine } from './studyScreen.js';

// The same for a sentence, which has two kinds of card (see sentences.js).
const SENTENCE_LABELS = {
  writing: 'review.labelSentenceWriting',
  meaning: 'review.labelSentenceReading',
};

const RADICAL_LABELS = {
  writing: 'review.labelRadicalWriting',
  meaning: 'review.labelRadicalMeaning',
};

const TYPE_LABELS = {
  writing: 'review.labelWriting',
  tone: 'review.labelTone',
  pinyin: 'review.labelPinyin',
  meaning: 'review.labelMeaning',
};

// The kind of card inside a sentence: "the writing card of 學".
const KIND_NAMES = {
  writing: 'review.kindWriting',
  tone: 'review.kindTone',
  pinyin: 'review.kindPinyin',
  meaning: 'review.kindMeaning',
};
const kindName = (type) => t(KIND_NAMES[type]);

// While waiting for the next card to become due, look again this often.
const RECHECK_MS = 15 * 1000;

// elements: the page elements review controls:
//   countsElement, typeElement, meaningElement, pinyinElement, pinyinButton,
//   gradeRow, verdictRow, practiceAgainButton, editWordButton, leechTag, donePanel, doneMessage, studyArea, scriptFlag,
//   those of the help with a leech, passed on whole (cardLeechHelp.js),
//   lessonNote, skipLessonButton, lessonNextButton, learnNextButton, addWordsButton,
//   startLevelButton, otherLevelButton, lessonBackButton, countsRow,
//   reviewNowButton, learnStrip, learnedPill,
//   and the parts of the study area that differ per kind of card:
//   wordRow, statusRow, strokeCountElement, writingRow, writingButtons, cardFace,
//   toneButtonRow
// flows:    { writing, tone, recall }: the three pieces of code named above
// settings: the current settings (see settings.js)
// editWord(word): opens the word's panel to change it; returns a promise for
//           { changed, word } (see edit() in wordsPanel.js)
// showWord(word, thisCard): opens the word's page; thisCard, if given, is the
//                  card it was opened from, for the strip at its top (wordPage.js)
// noteOf(word): a promise for the word's learning note, or null
// tappableText(element, text, script): fills an element with a learning note
//   whose words can be tapped (see cardTip.js)
// streakScreen: the pop-up for a day that counts for the streak
//   (streakScreen.js)
// catalog: which cards a word can have, its reading and tone answers
//   (cardCatalog.js); told here of words found to have no stroke data
//
// The deck studied is chosen with `deckButton`, at the top of Review and
// Learn, or `deckTag` on the card's top line in Review, which open the
// panel of decks (see "Studying one deck" and deckChooser.js).
//
// data: the words, cards and decks (studyData.js), read from and told of
// changes
// history: the past reviews and what they say (reviewHistory.js), told here of
// those saved: the streak, leeches, cards missed today
// forms: the learner's forms in the other script (otherScriptForms.js), for
//   learning them in Learn and the tip under a card in that script
// measureLineFor(word, script): a promise for the line of the word's
//   measure words, or null (wordPage.js), under the meaning of a meaning
//   card's answer and a new word's first look
// grammar: { pageOf(pattern), open(pattern), openList(), openSetting(), openStartSetting() }: a grammar
//   pattern's page (grammarPage.js), and the setting for them in Learn
//
// Returns { activate, deactivate, practice, refresh, ... }.
export function createReview(elements, flows, settings, editWord, showWord, noteOf, tappableText, streakScreen, catalog, data, history, forms, measureLineFor, grammar) {
  const {
    deckButton,
    deckTag,
    countsElement,
    typeElement,
    cardsLeftElement,
    meaningElement,
    pinyinElement,
    pinyinButton,
    gradeRow,
    verdictRow,
    practiceAgainButton,
    editWordButton,
    leechTag,
    listenButton,
    noticeElement,
    donePanel,
    doneMessage,
    studyArea,
    scriptFlag,
    lessonNote,
    skipLessonButton,
    lessonNextButton,
    learnNextButton,
    addWordsButton,
    startLevelButton,
    otherLevelButton,
    lessonBackButton,
    countsRow,
    reviewNowButton,
    learnStrip,
    wordRow,
    statusRow,
    strokeCountElement,
    writingRow,
    writingButtons,
    cardFace,
    toneButtonRow,
    learnFormsButton,
  } = elements;

  // The words, cards and decks are read from `data` (studyData.js), the one
  // copy the whole app holds: data.words(), data.decks(), and data.cards(),
  // card ID → card for every card that has been studied. What the study log
  // saves is put there (data.keep); what changes elsewhere is told here
  // (data.onChange, below).
  // Which cards a word can have, how it reads, the script it is studied in.
  const { readingOf, toneAnswersOf, hasCardType, otherCardsOf } = catalog;
  // What is saved when the learner answers (studyLog.js), saved here in the
  // database. Each call hands back what was saved, for the copy held here.
  const log = createStudyLog({
    store: {
      saveReview,
      saveKnown,
      saveWord: (word) => putAll('words', [word]).then(([saved]) => saved),
      startCardsOver,
    },
    catalog,
    getSettings: () => settings,
    newId: randomId,
  });
  // The cards Review plans: the catalog's, the own cards only of words in
  // the decks ticked (studiedCardType, below).
  const reviewCatalog = { ...catalog, hasCardType: (word, type) => studiedCardType(word, type) };

  // True while Review or Learn is the mode on screen, and which of the two:
  // 'review' shows the cards of learned words that are due; 'learn' teaches
  // the words that are waiting (see "Learning new words" below).
  let active = false;
  let mode = 'review';
  // True while the end of Review, or of today's words in Learn, is on
  // screen (showNext sets it): a moment for the streak screen.
  let atEnd = false;
  // True while a card is being shown for Free practice, or in practice at the
  // end of Review (`round`): it is not scheduled, gets no grade buttons, and
  // nothing is saved.
  let practicing = false;
  let recheckTimer = null;
  // "About this word" inside the card's frame (showCardAbout).
  const cardAboutButton = document.getElementById('card-about-button');

  // The card on screen: { word, type, card }, with card null if never studied.
  let current = null;
  // Set once the card has been answered: the time, what each grade would do,
  // which grade is suggested, and details of the answer to save.
  let finishedAt = null;
  let options = null;
  // How long the answer took, in milliseconds, kept in case it has to be
  // saved again (grade).
  let answerTook = null;
  let suggested = null;
  let answerDetails = null;
  // How long the card on screen, or the word in Learn, has taken so far
  // (timing.js): started when it comes up, stopped when it is graded or
  // learned. Time while the app is out of sight doesn't count.
  const stopwatch = createStopwatch();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      stopwatch.pause();
    } else {
      stopwatch.resume();
    }
  });

  // The meaning above a writing card; for a sentence, with the sentence
  // (its gap, or once answered all of it) on a line of its own under it.
  // The meaning takes the lines the room leaves (meaningFit.js), else is
  // cut off, a tap showing it all (clamp.js, `data-clamp`); the sentence
  // never is, being what is asked (the owner, 2026-10-21: where the meaning
  // took two lines, the gap was cut off).
  // Chinese in the meaning is left out, as it can be taken for the answer
  // (meaningWithoutChinese).
  function showMeaning(word, sentence, script) {
    meaningElement.classList.toggle('with-sentence', Boolean(sentence));
    if (!sentence) {
      fillWithoutChinese(meaningElement, word);
      labelMeaning(word);
      return;
    }
    const meaning = document.createElement('span');
    meaning.className = 'prompt-text';
    meaning.dataset.clamp = '';
    fillWithoutChinese(meaning, word);
    const line = document.createElement('span');
    line.className = 'cloze-sentence';
    line.lang = script === 'traditional' ? 'zh-Hant-TW' : 'zh-Hans-CN';
    line.textContent = sentence;
    meaningElement.replaceChildren(meaning, line);
    labelMeaning(word);
  }

  // Puts the word's part of speech ("noun", partOfSpeechLabel.js) with the
  // meaning above the card, just filled in: above it where there is room, else
  // in front of it (meaningFit.js). At once if the file is there,
  // so that nothing moves; the first time, when it has come, if the same
  // meaning still shows. A word with none known, a sentence, gets nothing.
  let labeledWord = null;
  // Fetched from the start, so that it is there for the first card.
  if (settings.partsOfSpeech) {
    loadPartsOfSpeech();
  }
  function labelMeaning(word) {
    labeledWord = word;
    if (!settings.partsOfSpeech) {
      return;
    }
    const put = () => {
      const label = partOfSpeechLabel(word.id);
      if (label && labeledWord === word && meaningElement.textContent !== '' && !meaningElement.querySelector('.pos-label')) {
        (meaningElement.querySelector('.prompt-text') ?? meaningElement).prepend(label);
      }
    };
    if (partsOfSpeechLoaded()) {
      put();
    } else {
      loadPartsOfSpeech().then(put);
    }
  }

  // The same on the card's face, on a line above the meaning: with a meaning
  // card's answer, never before it ("verb" would give some of it away), and
  // at a new word's first look.
  function addPartOfSpeech(word, still) {
    if (!settings.partsOfSpeech) {
      return;
    }
    const put = () => {
      const label = partOfSpeechLabel(word.id);
      const meaning = cardFace.querySelector('.face-meaning');
      if (label && meaning && still() && !cardFace.querySelector('.pos-label')) {
        label.classList.add('face-pos');
        meaning.before(label);
      }
    };
    if (partsOfSpeechLoaded()) {
      put();
    } else {
      loadPartsOfSpeech().then(put);
    }
  }

  // A meaning without its Chinese (fillWithoutChinese in lang.js), the
  // Chinese kept marked in the script the word is shown in.
  function fillWithoutChinese(element, word) {
    fillMeaning(element, word.definition, cardScript(word));
  }

  // The kind of card, above it: "Writing", "Sentence · reading".
  function labelFor(word, type) {
    if (isPatternCard(word)) {
      return t('grammar.title');
    }
    return t(isSentence(word) ? SENTENCE_LABELS[type] : isRadical(word) ? RADICAL_LABELS[type] : TYPE_LABELS[type]);
  }

  // Shows the parts of the study area that the given kind of card uses, and
  // hides the rest.
  function showPartsFor(type) {
    // A tip on the face belongs to the card it was put on (addTip).
    cardFace.classList.remove('with-tip', 'grammar');
    gradeRow.classList.remove('choice');
    const writing = type === 'writing';
    const tone = type === 'tone';
    writingRow.hidden = !writing;
    writingButtons.hidden = !writing;
    writingButtons.classList.remove('tools-away');
    endPractice();
    cardFace.hidden = writing;
    toneButtonRow.hidden = !tone;
    // The row of slots and the status line belong to writing and tone cards.
    // On the other kinds they keep their room and are only made invisible
    // ("ghost"), so that the card sits at the same height whatever kind it
    // is: going from one step of a lesson to the next must not make it jump.
    wordRow.hidden = false;
    statusRow.hidden = false;
    wordRow.classList.toggle('ghost', !(writing || tone));
    statusRow.classList.toggle('ghost', !(writing || tone));
    // A word of one character has no row of slots on any of its cards.
    if (current) {
      wordRow.classList.toggle('single', Array.from(current.word[cardScript(current.word)]).length === 1);
    }
    // These belong to the writing card and may be left over from the last
    // one. (A writing card shows its stroke count again when it starts.)
    strokeCountElement.hidden = true;
    // Shown again by wordFlow.js between the characters of a writing card.
    verdictRow.hidden = true;
    // A sentence's writing card has its sentence under the meaning (showMeaning).
    meaningElement.classList.remove('with-sentence');
    // The help with a leech belongs to the card it was begun on.
    leechHelp.putAway();
    // Made invisible at a new word's first look (lesson.js).
    meaningElement.classList.remove('ghost');
    pinyinElement.classList.remove('ghost');
  }

  // Above the card: a note if this word is in another script than the rest
  // of the deck. Pass null to take it away.
  function showScriptFlag(word) {
    fillMixed(scriptFlag, word ? scriptFlagFor(word, settings, cardScript(word)) : '', word ? cardScript(word) : settings.script);
    scriptFlag.hidden = scriptFlag.textContent === '';
    // It lies in the face's top corner: the face's text starts below it.
    cardFace.classList.toggle('flagged', !scriptFlag.hidden);
  }

  function stopFlows() {
    flows.tone.stop();
    flows.recall.stop();
  }

  // A word's reading keeps to one line above the writing area, which would
  // move down if it took two (docs/pitfalls.md): in zhuyin and pinyin both,
  // with the other region's reading beside it, it can be too long for a
  // phone (2026-10-26). Then the other region's reading is left out, then
  // the reading is a size smaller (in a span, so the line keeps its
  // height), and only then cut short with "…". A sentence's may wrap.
  function showPinyin() {
    const described = describeReading(readingOf(current.word));
    const text = document.createElement('span');
    pinyinElement.replaceChildren(text);
    const oneLine = !isSentence(current.word);
    pinyinElement.classList.toggle('one-line', oneLine);
    pinyinElement.classList.remove('smaller');
    pinyinElement.hidden = false;
    pinyinButton.hidden = true;
    // Measured with the line on show: scrollWidth is how wide the text
    // would be, clientWidth the room (a pixel allowed for rounding).
    const fits = () => pinyinElement.scrollWidth <= pinyinElement.clientWidth + 1;
    const tries = described.other ? [`${described.main} (${described.other})`, described.main] : [described.main];
    for (const shown of tries) {
      fillReading(text, shown);
      if (!oneLine || fits()) {
        return;
      }
    }
    pinyinElement.classList.add('smaller');
  }

  pinyinButton.addEventListener('click', showPinyin);

  // Practicing again (see practiceWhenDone in wordFlow.js): Clear, Show
  // outline and Animate take the grades' place while the character is
  // written again, as before the card was answered, and the grades come back
  // once it is, or at "Done practicing", which takes the place of "Practice
  // again" meanwhile (donePracticing). Until 2026-10-27 the tools came back
  // under the grades, a second row that short phones needed for the area
  // (the owner).
  // True while the grades are put away for practice.
  let gradesAway = false;
  function startPractice() {
    // Tracing a leech is practice too, but with only "Skip tracing" under
    // the area (cardLeechHelp.js).
    if (flows.writing.isTracing()) {
      writingButtons.hidden = true;
      gradeRow.hidden = true;
      return;
    }
    // Out of the way of the writing while practicing.
    cardAboutButton.hidden = true;
    writingButtons.hidden = false;
    // Once answered (graded in Review, or "Next card" in practice at its
    // end), the way back to the grades; not while the word is unfinished.
    gradesAway = Boolean(options || (practicing && round.isOn()));
    gradeRow.hidden = true;
    practiceAgainButton.textContent = t('study.donePracticing');
    practiceAgainButton.hidden = !gradesAway;
    studyArea.classList.add('practicing');
  }

  function endPractice() {
    studyArea.classList.remove('practicing');
  }

  // The character practiced is written, or "Done practicing": the grades
  // (or "Next card") again.
  function donePracticing() {
    endPractice();
    if (!gradesAway) {
      return;
    }
    gradesAway = false;
    writingButtons.hidden = true;
    practiceAgainButton.textContent = t('study.practiceAgainButton');
    practiceAgainButton.hidden = false;
    gradeRow.hidden = false;
    showCardAbout();
  }

  practiceAgainButton.addEventListener('click', () => (gradesAway ? donePracticing() : flows.writing.practiceAgain()));

  function hideGrades() {
    gradeRow.hidden = true;
    gradesAway = false;
    practiceAgainButton.textContent = t('study.practiceAgainButton');
    practiceAgainButton.hidden = true;
    editWordButton.hidden = true;
    cardAboutButton.hidden = true;
    leechTag.hidden = true;
    options = null;
  }

  // "Leech" beside the kind of card, on a card that keeps being forgotten,
  // once it is answered: the moment to think of a way to remember it. Not
  // before (the owner, 2026-10-26): that a card keeps being forgotten is a
  // hint in itself, and the word's page it opens shows the word. Put away
  // again with the grades (hideGrades).
  function showLeechTag() {
    if (!current || practicing) {
      leechTag.hidden = true;
      return;
    }
    // A leech before this answer that this answer tames: "Tamed ✓" in
    // its place, for this answer only (the owner, 2026-12-01); after that
    // the card is like any other, with no tag, until forgotten again.
    const leech = leechAnswered();
    const tamed = !leech && history.isLeech(current.card);
    leechTag.hidden = !(leech || tamed);
    leechTag.classList.toggle('tamed', tamed);
    leechTag.textContent = t(tamed ? 'review.tamedTag' : 'review.leechTag');
  }

  // ---- The card up, for the modes with files of their own ----
  //
  // Looking back, the lesson and Learn draw with the same code as a card of
  // Review (lookBack.js, lesson.js, learn.js): the card there is now, putting
  // a word up, and filling in or clearing the parts of the study area.
  const cardUp = {
    current: () => current,
    putUp(card) {
      current = card;
      screen.card();
      showScriptFlag(card.word);
    },
    scriptOf: cardScript,
    readingOf,
    labelFor,
    showScriptFlag,
    showPartsFor,
    showMeaning,
    labelMeaning,
    fillWithoutChinese,
    showPinyin,
    showCardAbout,
    addPartOfSpeech,
    addMeasureLine,
    addTip,
    offerListen,
    speak: speakCurrent,
    stopFlows,
    hideGrades,
  };

  // ---- Help with a leech (cardLeechHelp.js) ----
  //
  // Its missed characters traced before the grades, and a way to remember
  // them. While it lasts the grades and "Practice again" wait ("Skip
  // tracing" is in their place); "About this word" stays on the area's edge,
  // for a look at the word while tracing (the owner, 2026-12-04).
  const leechHelp = createCardLeechHelp(elements, {
    writing: flows.writing,
    settings,
    history,
    readingOf,
    scriptOf: cardScript,
    tappableText,
    keepWord,
    isUp: (shown) => current === shown,
    onStart: () => {
      gradeRow.hidden = true;
      practiceAgainButton.hidden = true;
      showCardAbout();
    },
    onDone: () => {
      if (options) {
        gradeRow.hidden = false;
        practiceAgainButton.hidden = false;
        showCardAbout();
      }
    },
  });

  // True if the card on screen, as just answered, is a leech: a tamed one
  // answered wrong is one again, and one answered right a week after it was
  // last forgotten is tamed by this answer (leeches.js). Only writing and
  // tone cards are judged by the app; a meaning or pinyin card's answer is
  // the learner's to grade, so it goes by the card as it was.
  function leechAnswered() {
    const judged = current.type === 'writing' || current.type === 'tone';
    return history.isLeechOnceAnswered(
      current.card,
      judged && suggested !== null ? suggested !== AGAIN : null,
      finishedAt ? finishedAt.getTime() : Date.now(),
    );
  }
  leechTag.addEventListener('click', () => openAbout());

  // ---- Which screen is up ----
  //
  // A card, "How many cards?", or an end with its buttons: one at a time,
  // each declared whole (studyScreen.js). What comes next is decided in
  // nextScreen.js.
  const page = document.querySelector('main');
  const screen = createStudyScreen({
    page,
    studyArea,
    typeElement,
    learnStrip,
    donePanel,
    doneMessage,
    buttons: {
      reviewNow: reviewNowButton,
      learnNext: learnNextButton,
      learnForms: learnFormsButton,
      grammarList: document.getElementById('grammar-list-button'),
      practiceRound: document.getElementById('practice-round-button'),
      practiceAll: document.getElementById('practice-all-button'),
      startLevel: startLevelButton,
      addWords: addWordsButton,
      otherLevel: otherLevelButton,
      lessonBack: lessonBackButton,
      more: document.getElementById('review-more-button'),
      lookBack: document.getElementById('look-back-button'),
      roundBack: document.getElementById('round-back-button'),
    },
    startPanel: document.getElementById('review-start'),
    startCount: document.getElementById('review-start-count'),
    allButton: document.getElementById('review-all-button'),
    limitButtons: [...document.querySelectorAll('#review-limit-buttons [data-limit]')],
    otherButton: document.getElementById('review-other-button'),
    otherForm: document.getElementById('review-other-form'),
    otherInput: document.getElementById('review-other-input'),
  });

  // No card on screen any more: an end, or the screen that asks how many
  // (screen.end and screen.ask). showEnd returns as screen.end does.
  function takeCardAway() {
    current = null;
    offerListen(false);
    // From the end of Review, which looks again every few seconds.
    clearTimeout(recheckTimer);
  }
  function showEnd(what) {
    takeCardAway();
    return screen.end(what);
  }
  function showAsk(what) {
    takeCardAway();
    screen.ask(what);
  }

  // Puts a card of Review, or of practice, on screen. label(): writes the
  // line above it; withLesson: whether a writing card starts with its lesson
  // (lesson.js). False if its word can't be written after all, having no
  // stroke data.
  async function putCardUp(card, label, withLesson = false) {
    current = card;
    screen.card();
    showScriptFlag(card.word);
    showPartsFor(card.type);
    // (Hearing a pattern's sentence would give its missing word away.)
    offerListen((card.type === 'writing' || card.type === 'meaning') && !isPatternCard(card.word));
    label();
    if (card.type === 'tone') {
      showToneCard();
    } else if (isPatternCard(card.word)) {
      await showPatternCard();
    } else if (card.type !== 'writing') {
      showRecallCard(card.type);
    } else {
      const started = withLesson
        ? await lesson.start(catalog.lessonStepsFor(card.word, { newWord: false, script: cardScript(card.word) }))
        : await showWritingCard();
      // (null, or `current` changed: another card came up while this one's
      // stroke data loaded, and it is shown instead.)
      if (started === false && current === card) {
        noStrokeData(card.word);
        return false;
      }
    }
    return true;
  }

  // ---- Hearing the word ----

  // The loudspeaker beside the kind of card. It is there whenever hearing
  // the word does not give the answer away: all through a new word's lesson;
  // from the start on a meaning card (which shows the word) and on a writing
  // card (whose pinyin can be shown at any time without it counting); and on
  // a pinyin or tone card once the answer is given.
  let listenOffers = 0;
  function offerListen(wanted) {
    listenOffers += 1;
    const offer = listenOffers;
    listenButton.classList.remove('no-sound');
    listenButton.title = t('review.hearTheWord');
    // A radical with no reading is not said aloud (see radicals.js).
    listenButton.hidden = !wanted || settings.sound === 'off' || (current !== null && isRadical(current.word));
    // A sentence only from its recording: hidden until one is known to be
    // there, and hidden if there is none (the owner, 2026-12-14).
    if (!listenButton.hidden && current !== null && isSentence(current.word)) {
      const { word } = current;
      listenButton.hidden = true;
      hasSentenceRecording(word.simplified).then((has) => {
        // Nothing changed meanwhile (the next card, or the step's answer).
        if (has && offer === listenOffers && current !== null && current.word === word) {
          listenButton.hidden = false;
        }
      });
    }
  }

  // Speaks the word of the card on screen, in the reading shown for it.
  async function speakCurrent() {
    if (!current || isRadical(current.word)) {
      return;
    }
    const { word } = current;
    const spoken = await speak(
      word,
      readingOf(word).primary,
      settings.pronunciation === 'taiwan' ? 'taiwan' : 'mainland',
      settings.volume,
    );
    // Another word was asked to be spoken meanwhile: that one is heard.
    if (spoken === 'overtaken') {
      return;
    }
    // How it was spoken is noted on the button for the browser tests; and
    // the button says so if the word could not be spoken at all.
    listenButton.dataset.spoken = `${word.id} ${spoken}`;
    if (!spoken && current && current.word === word) {
      listenButton.classList.add('no-sound');
      listenButton.title = t('review.noSound');
    }
  }

  listenButton.addEventListener('click', speakCurrent);

  // "About this word", shown with the grades: the word's page, with its
  // note, an example sentence and how its characters are built.
  // Opened from a card, the page has a strip at its top for that card, with
  // Suspend and Start over (UX review, item 16; the owner, 2026-10-17): from
  // Words that is five or six taps. Either one takes the card out of Review
  // there and then, ungraded, and the next one comes, as "Suspend this card"
  // does for a leech.
  // "About this word" inside the card's frame once it is answered, on every
  // kind of card (the owner, 2026-10-18: as on a meaning card, where it was
  // at the bottom of the learning note; it replaces "About" in the top
  // line). On a writing card it lies over the writing area's bottom edge;
  // on the other kinds it is moved into the card's face. A learning note on
  // the face brings its own (cardTip.js), which does the same.
  function showCardAbout() {
    cardAboutButton.textContent = t(isSentence(current.word) ? 'review.aboutSentence' : 'study.cardAboutButton');
    if (!writingRow.hidden) {
      writingRow.append(cardAboutButton);
      cardAboutButton.hidden = false;
      return;
    }
    cardFace.append(cardAboutButton);
    cardAboutButton.hidden = Boolean(cardFace.querySelector('.face-tip-more'));
  }
  // A tap on it must not also count as a tap on the card's face (on a tone
  // card a finger coming down starts a tone mark).
  cardAboutButton.addEventListener('pointerdown', (event) => event.stopPropagation());
  cardAboutButton.addEventListener('pointerup', (event) => event.stopPropagation());
  cardAboutButton.addEventListener('click', (event) => {
    event.stopPropagation();
    openAbout();
  });

  function openAbout() {
    if (!current) {
      return;
    }
    const shown = current;
    const { word, type, card } = current;
    // A card looked back at can be managed too (the owner, 2026-10-31: it is
    // still Review), though graded; it is left for the next card afresh.
    const past = lookBack.entry();
    const manageable = () => current === shown && Boolean(options || (past && lookBack.isOn()));
    // Free practice has no card of its own to manage, and a card already
    // graded is done with, unless looked back at.
    const thisCard = practicing || !manageable()
      ? null
      : {
          wordId: word.id,
          // Without "· 1 back".
          label: past ? labelFor(word, type) : typeElement.textContent,
          // On a leech, what that is and where leeches are listed.
          facts: history.isLeech(card)
            ? t('review.leech', { count: lapsesOf(card) })
            : lapsesOf(card) > 0
              ? t('review.forgotten', { count: lapsesOf(card) })
              : '',
          // Each returns true once done, and the page then closes.
          async suspend() {
            if (!manageable()) {
              return false;
            }
            options = null;
            await suspend(word, type);
            lookBack.leaveCard();
            showNotice(t('review.suspendedCard', { kind: kindName(type), word: word[cardScript(word)] }));
            return true;
          },
          async startOver() {
            if (current !== shown || !options) {
              return false;
            }
            const confirmed = await ask({
              question: t('review.startOverQuestion', { kind: kindName(type) }),
              detail: t('review.startOverDetail'),
              yes: t('review.startOverYes'),
              danger: true,
            });
            if (!confirmed || !manageable()) {
              return false;
            }
            options = null;
            lookBack.forget(past);
            await startOver(word, type);
            lookBack.leaveCard();
            showNotice(t('review.startedOver', { kind: kindName(type), word: word[cardScript(word)] }));
            return true;
          },
        };
    // From a card in the other script, its forms on the page are unfolded.
    showWord(word, thisCard, { formsOpen: Boolean(shown.other) });
  }

  // "Edit word", shown with the grades: a mistake in a word is usually
  // noticed when its answer is on screen. Opens the word's panel.
  editWordButton.addEventListener('click', async () => {
    const shown = current;
    const before = current.word;
    const result = await editWord(before);
    // Nothing saved, or the card moved on in the meantime.
    if (!result.changed || current !== shown) {
      return;
    }
    const after = result.word;
    // The word is read again for every screen (studyData.js) before this.
    // (When it was saved always differs, and is not counted: wordRecord.js.)
    const onlyMeaningChanged = after && changedFields(before, after).every((field) => field === 'definition');
    if (onlyMeaningChanged) {
      // The answer stays up with the corrected meaning, still to be graded.
      current.word = after;
      // (Above a writing card, and a tone or pinyin card not yet answered.)
      if (current.type === 'writing' || (current.type !== 'meaning' && meaningElement.textContent !== '')) {
        fillWithoutChinese(meaningElement, after);
        labelMeaning(after);
      }
      flows.recall.update(after);
      flows.tone.update(after);
    } else {
      // Anything else changes what the card asks or which answers are right,
      // so the card is shown again (or the next one, if the word is gone).
      showNext();
    }
  });

  // After the words are read afresh (studyData.js): a word removed or renamed while
  // Review or Learn was open, from a word's page (About, then Edit, then
  // Remove), is forgotten here too. Its card on screen is left for the next
  // one, as after "Edit word" above; it leaves today's words in Learn, the
  // cards to look back at, and a practice round. Without this, Learn went on
  // teaching a word just removed. While looking back, the gone word's
  // card being one of those graded or the one set aside, Review goes on to
  // the next card too, rather than keep track of where it was.
  function forgetGoneWords() {
    const present = new Set(data.words().map((word) => word.id));
    const pastGone = lookBack.keepOnly(present);
    round.keepOnly(present);
    const goneLearned = learn.keepOnly(present);
    // Learn's summary of today's words (no card up).
    if (active && !current && mode === 'learn' && !formsLesson.isChosen() && !grammarChoice.isChosen() && goneLearned > 0 && screen.isSummary()) {
      learn.showWithout(goneLearned);
      return;
    }
    if (!active || !current || current.repeating) {
      return;
    }
    if (!present.has(current.word.id) || pastGone) {
      showNext();
    } else if (goneLearned > 0) {
      learn.showStrip();
    }
  }

  // A line above the card for something that just happened; '' takes it away.
  function showNotice(text) {
    noticeElement.textContent = text;
    noticeElement.hidden = text === '';
  }

  // A word as the study log saved it, in place of the one held under its ID.
  function keepWord(saved) {
    data.keep({ words: [saved] });
  }

  // Suspends one kind of card of a word, here and in the database.
  async function suspend(word, type) {
    keepWord(await log.suspend(word, type));
  }

  // Starts one kind of card of a word over, here and in the database (see
  // startOver in studyLog.js).
  async function startOver(word, type) {
    const { word: saved, cardIds } = await log.startOver(word, type);
    data.keep({ words: [saved], goneCardIds: cardIds });
  }

  // Saves the review with the chosen grade and moves on.
  async function grade(value) {
    if (practicing) {
      if (round.isOn()) {
        // In practice at the end of Review: on to the next card, once (not
        // again for a double tap, which finds the button put away).
        if (!gradeRow.hidden) {
          hideGrades();
          round.cardDone();
        }
        return;
      }
      // In Free practice, "continue" just shows the same card again.
      practice(current.word, current.type);
      return;
    }
    if (!options) {
      return; // already graded, e.g. a double tap
    }
    showNotice('');
    // With two buttons, a Hard or Easy (the suggestion, accepted by a tap on
    // the writing area) is recorded as Good: Right.
    value = gradeFor(value, settings.gradeButtons);
    const offered = options;
    const chosen = options[value];
    options = null;
    answerTook = stopwatch.stop() ?? answerTook;
    const { word, type, card } = current;
    // Saved, with the card suspended if it became a leech (studyLog.js).
    let recorded;
    try {
      recorded = await log.record({
        word,
        type,
        card,
        other: Boolean(current.other),
        script: current.script,
        grade: value,
        outcome: chosen,
        suggestedGrade: suggested,
        time: finishedAt.getTime(),
        duration: answerTook,
        details: answerDetails,
      });
    } catch (error) {
      // Not saved (the storage is full, say): the grades can be tapped
      // again, if the card is still up. errors.js says something went wrong.
      if (current?.card === card && current.word === word && !gradeRow.hidden) {
        options = offered;
      }
      throw error;
    }
    const { card: newCard, review, suspended } = recorded;
    if (sitting) {
      sitting.done += 1;
    }
    data.keep({ cards: [newCard] });
    history.add([review]);
    lookBack.remember({
      word,
      type,
      script: review.script,
      other: Boolean(current.other),
      cardBefore: card,
      card: newCard,
      review,
      drawings: type === 'writing' ? flows.writing.drawings() : null,
      withSentence: Boolean(current.withSentence),
    });
    // Forgotten once too often: with that setting, the card was suspended.
    if (suspended) {
      keepWord(suspended);
      // Said above the next card, until that one is graded.
      showNotice(
        t('review.suspendedLeechNow', {
          kind: kindName(type),
          word: word[cardScript(word)],
          count: lapsesOf(newCard),
        }),
      );
    }
    showNext();
    noteStreak();
  }

  // ---- Looking back at cards already graded (lookBack.js) ----

  const lookBack = createLookBack({ ...elements, cardAboutButton }, {
    flows,
    settings,
    data,
    history,
    log,
    stopwatch,
    card: cardUp,
    answer: {
      take: () => ({ current, options, finishedAt, suggested, answerDetails, gradesAway }),
      giveBack(saved) {
        ({ current, options, finishedAt, suggested, answerDetails, gradesAway } = saved);
      },
    },
    putUp(card) {
      // From the end of Review, which looks again every few seconds.
      clearTimeout(recheckTimer);
      screen.card();
      stopFlows();
      hideGrades();
      lesson.end();
      showNotice('');
      current = card;
    },
    showNotice,
    goOn: showNext,
  });
  document.getElementById('look-back-button').addEventListener('click', lookBack.fromEnd);

  // For the card about to be shown: ‹ to the cards graded before it, or null
  // where there is none, and in a lesson, Free practice or Learn.
  function backToCard() {
    return mode === 'review' && !practicing && !lesson.isOn() ? lookBack.backToCard() : null;
  }

  // ---- Streaks (streak.js) ----

  const streakGoal = () => ({ cards: settings.streakCards, words: settings.streakWords });

  // After a grade or a word learned, the moment today may start to count
  // (streakScreen.js says when what is shown): the streak screen at once the
  // first time ever, or when this was the end of Review or of today's words
  // in Learn; otherwise the small pill, so studying goes on undisturbed.
  // showNext() has just set `atEnd`: it does so before it first waits.
  function noteStreak() {
    if (!settings.streaks) {
      return;
    }
    if (!history.isRead()) {
      history.whenRead().then(noteStreak);
      return;
    }
    const now = Date.now();
    const shown = atEnd || streakScreen.isFirst() ? showStreakIfWaiting() : false;
    if (!shown) {
      streakScreen.showPill(history.streak(now), studyDayKey(now), streakGoal());
    }
  }

  // The streak screen, if today counts and it hasn't been shown today: at
  // a pause in studying. then: what to do once it is closed. True if shown.
  function showStreakIfWaiting(then = null) {
    // Not yet while the app is starting: it waits for the next pause.
    if (!settings.streaks || !history.isRead()) {
      return false;
    }
    const now = Date.now();
    return streakScreen.showIfNew(history.streak(now), studyDayKey(now), streakGoal(), then);
  }

  // Shows the grade buttons (four, or Wrong and Right: the setting
  // gradeButtons) with the suggested one highlighted.
  // In practice at the end of Review, one button in their place, "Next
  // card", as a tap on the card does: nothing is graded.
  // "I know 学" on a weak character practiced from the Words tab (the owner,
  // 2026-12-10: the grader marks some missed for messy writing though they
  // are known). In the grades' row beside "Next card", one row as always
  // (docs/pitfalls.md). The character joins the setting knownChars, as "I
  // know 大" while tracing a leech does: left out of "Characters you miss in
  // several words", not traced in leeches, counted as written well; undone
  // on the character's page. Then the next card.
  function knownWeakCharLink() {
    const char = current?.word?.[cardScript(current.word)];
    if (!char || Array.from(char).length !== 1) {
      return null;
    }
    const link = document.createElement('button');
    link.type = 'button';
    link.className = 'link-button known-weak-char';
    fillMixed(link, t('review.knowWeakChar', { char }), cardScript(current.word));
    link.setAttribute('aria-label', t('review.knowWeakCharLabel', { char }));
    link.addEventListener('click', async () => {
      const known = settings.knownChars || [];
      if (!known.includes(char)) {
        await settings.change('knownChars', [...known, char], { quiet: true });
      }
      grade(GOOD);
    });
    return link;
  }

  function renderGrades() {
    gradeRow.replaceChildren();
    const buttons = practicing ? [] : gradeButtons(settings.gradeButtons);
    // A weak character practiced: "I know 学" beside "Next card".
    const knownLink = practicing && round.ofCharacters() ? knownWeakCharLink() : null;
    gradeRow.classList.toggle('two', buttons.length === 2 || Boolean(knownLink));
    gradeRow.classList.toggle('one', practicing && !knownLink);
    if (practicing) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'grade primary';
      button.textContent = t('review.practiceNextCard');
      button.title = t('review.gradeKey', { grade: button.textContent, key: 1 });
      button.setAttribute('aria-keyshortcuts', '1');
      button.addEventListener('click', () => grade(GOOD));
      gradeRow.appendChild(button);
      if (knownLink) {
        gradeRow.appendChild(knownLink);
      }
    }
    for (const [index, { value, label }] of buttons.entries()) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = value === gradeFor(suggested, settings.gradeButtons) ? 'grade primary' : 'grade';
      // Its key on a keyboard (see gradeByKey): shown when the mouse rests
      // on it, and told to screen readers by aria-keyshortcuts.
      button.title = t('review.gradeKey', { grade: label, key: index + 1 });
      button.setAttribute('aria-keyshortcuts', String(index + 1));
      // Each button says when the card would come back.
      const wait = document.createElement('span');
      wait.className = 'wait';
      wait.textContent = formatInterval(options[value].due - finishedAt.getTime());
      button.append(label, wait);
      button.addEventListener('click', () => grade(value));
      gradeRow.appendChild(button);
    }
    // A verdict overruled while a leech is traced: the grades are ready,
    // but wait until tracing ends (onDone of leechHelp shows them).
    if (flows.writing.isTracing()) {
      return;
    }
    gradeRow.hidden = false;
    // Not on a weak character practiced: its word may be one made for it
    // from the dictionary, not the learner's (practiceCharacters).
    editWordButton.hidden = round.ofCharacters();
    showCardAbout();
    offerListen(true);
    showLeechTag();
  }

  // On a keyboard, the keys 1 to 4 press the grade buttons, Again to Easy
  // (the owner, 2026-10-15; Anki and Skritter do the same), or 1 and 2 for
  // Wrong and Right. Only while the grades are showing and no pop-up panel
  // is open, and not while typing in a box.
  function gradeByKey(event) {
    const number = Number(event.key);
    if (!Number.isInteger(number) || number < 1 || number > gradeRow.children.length) {
      return;
    }
    const typing = event.target.closest?.('input, select, textarea, [contenteditable]');
    // (offsetParent is null when the row is not on screen, e.g. while
    // another tab is open with a card still waiting to be graded.)
    if (gradeRow.offsetParent === null || typing || event.repeat || event.ctrlKey || event.altKey || event.metaKey) {
      return;
    }
    if (document.querySelector('dialog[open]')) {
      return;
    }
    event.preventDefault();
    gradeRow.children[number - 1]?.click();
  }
  document.addEventListener('keydown', gradeByKey);

  // The card has been answered: work out what each grade would do and offer
  // the grade buttons.
  function offerGrades(suggestedGrade, details) {
    // Once a tone or pinyin card is answered, its meaning is on the card:
    // not twice (the owner, 2026-10-25).
    if (current.type === 'tone' || current.type === 'pinyin') {
      meaningElement.textContent = '';
    }
    // Free practice has nothing in the grades' place; practice at the end
    // of Review has "Next card" (renderGrades).
    if (practicing && !round.isOn()) {
      return;
    }
    if (!practicing) {
      finishedAt = new Date();
      answerTook = null;
      options = gradeOptions(current.card ? current.card.fsrsState : null, finishedAt);
      suggested = suggestedGrade;
      answerDetails = details;
    }
    // Once answered, only the grades are under the card: Clear, Show
    // outline and Animate, or the tone buttons, are no use any more (UX
    // review item 10; the owner chose this from pictures on 2026-10-17, over
    // keeping Animate as a quiet button). The next card's showPartsFor
    // brings back what it needs.
    writingButtons.hidden = true;
    toneButtonRow.hidden = true;
    // A written word can be practiced again, as often as wanted, without
    // changing its grade (the owner, 2026-10-17).
    practiceAgainButton.hidden = writingRow.hidden;
    renderGrades();
    // A tip beside them, the first time (tips.js); not beside "Next card".
    if (!practicing) {
      document.dispatchEvent(new CustomEvent('screen-shown', { detail: 'grades' }));
    }
    if (settings.sound === 'auto') {
      speakCurrent();
    }
  }

  // ---- The four kinds of card ----

  // Returns false if the word can't be written (no stroke data), null if
  // another word was asked for while its data loaded (wordFlow.start).
  async function showWritingCard() {
    const { word } = current;
    const script = cardScript(word);
    // What is written: the word; or for a sentence its missing word, with
    // the sentence and its gap shown under the meaning, or all of it.
    // A weak character practiced: its words with it left out, "什～ · 怎～",
    // under its meaning as a sentence's gap is (practiceCharacters).
    const asked = isSentence(word)
      ? sentenceWriting(word, script, settings.sentenceWriting)
      : { text: word[script], prompt: current.cue || null };
    const showPrompt = (sentence) => showMeaning(word, sentence, script);
    showPrompt(asked.prompt);
    // Kept for looking back at the card (the sentence shown in full then).
    current.withSentence = Boolean(asked.prompt);
    if (!practicing && !lesson.isOn()) {
      leechHelp.cardCameUp(current, Array.from(asked.text).filter((char) => char.trim() !== '').length);
    }
    // "Show pinyin", "Show zhuyin" or, with both, "Show reading".
    pinyinButton.textContent = t(PINYIN_BUTTON[readingStyle()]);
    pinyinButton.hidden = false;

    // What to save about a written word.
    const details = (result) => ({
      mistakesPerChar: result.mistakesPerChar,
      // The verdict on each character (true = passed), and what the app had
      // proposed before any overruling.
      passedPerChar: result.passedPerChar,
      suggestedPerChar: result.suggestedPerChar,
      // For characters with two accepted stroke orders, which one was
      // written: 'moe' or 'mainland'. null for all other characters.
      orderPerChar: result.orderPerChar,
      // True for characters that were skipped with the skip button.
      skippedPerChar: result.skippedPerChar,
      // True where the next stroke was flashed as a hint.
      hintPerChar: result.hintPerChar,
    });

    return flows.writing.start(asked.text, {
      script,
      rawInput: settings.rawInput,
      hideMistakes: !settings.mistakeCount,
      continueLabel: null,
      hideOutline: true,
      // The stroke count is a hint: kept out of sight in Review unless the
      // setting says otherwise, but shown while a word is being taught (the
      // last step of a lesson comes here too). The owner's choice, 2026-10-15.
      hideStrokeCount: !settings.strokeCountInReview && !lesson.isOn(),
      // How a hint counts is a setting (the owner, 2026-10-15).
      judgeChar: (facts) => judgeChar({ ...facts, hintCountsAs: settings.hintCountsAs }),
      // Right and missed for each character but the last, in the grades' place.
      verdictButtons: true,
      // Starting a character over after the word was finished (the back
      // arrow to a skipped one) takes the grade buttons away
      // again until it is finished once more, and brings back Clear, Show
      // outline and Animate, which offerGrades put away.
      onCharStart: () => {
        hideGrades();
        writingButtons.hidden = false;
      },
      // Once written, it can be practiced again (practice-again-button, or a
      // swipe up), which changes nothing.
      practiceWhenDone: true,
      onPracticeStart: startPractice,
      // Back from practicing an earlier character to the one still to be
      // written (the arrows, wordFlow.js).
      onPracticeEnd: endPractice,
      // The finished word's character written again.
      onPracticeDone: donePracticing,
      onWordDone(result) {
        showPinyin();
        // The gap is filled in: the whole sentence is shown.
        if (asked.prompt) {
          showPrompt(word[script]);
        }
        offerGrades(suggestGrade(result), details(result));
        // A leech with characters missed: traced once before the grades.
        if (!practicing && !lesson.isOn()) {
          leechHelp.answered(current, result, finishedAt.getTime());
        }
      },
      // The last character's verdict was overruled, which can change the suggestion.
      onVerdictChange(result) {
        if (options) {
          suggested = suggestGrade(result);
          answerDetails = details(result);
          renderGrades();
        }
      },
      // Tapping the writing area accepts the suggested grade.
      onContinue: () => grade(suggested),
      // ‹ on a word not yet touched: the cards graded before.
      backToCard: backToCard(),
    });
  }

  // A leech's tone card: whether a wrong tone repeats the one given when it
  // was last forgotten (sameWrongTones in leechHelp.js). The word's reviews
  // are read for it, only for a leech (an index makes that quick, db.js);
  // until they are here, nothing repeats.
  let toneRepeats = () => false;
  function lookUpToneRepeats(shown) {
    toneRepeats = () => false;
    const { word, card } = shown;
    if (practicing || lapsesOf(card) < settings.leechLapses) {
      return;
    }
    getReviewsOfWord(word.id).then((reviews) => {
      if (current !== shown) {
        return;
      }
      const lastMiss = reviews
        .filter((review) => review.cardId === card.id && review.grade === AGAIN && !review.markedKnown)
        .sort((a, b) => a.time - b.time)
        .at(-1);
      toneRepeats = sameWrongTones(lastMiss);
    });
  }

  function showToneCard() {
    const { word } = current;
    lookUpToneRepeats(current);
    showAskedMeaning(word);
    // What to save about a tone card.
    const details = ({ givenTones, passedPerChar, variantPerChar }) => ({
      givenTones,
      passedPerChar,
      // True where a tone was accepted only as a regional or neutral-tone variant.
      variantPerChar,
      pronunciation: settings.pronunciation,
    });
    flows.tone.start({
      word,
      script: cardScript(word),
      reading: readingOf(word),
      answers: toneAnswersOf(word),
      offerHelp: history.newToTones(),
      // On a leech: "You said jià last time too."
      repeatsLastMiss: (position, tone) => toneRepeats(position, tone),
      onDone(result) {
        offerGrades(suggestToneGrade(result.passedPerChar), details(result));
      },
      // A box tapped once answered: the suggestion follows (as for writing).
      onVerdictChange(result) {
        if (options) {
          suggested = suggestToneGrade(result.passedPerChar);
          answerDetails = details(result);
          renderGrades();
        }
      },
      onContinue: () => grade(suggested),
      backToCard: backToCard(),
    });
  }

  // Meaning and pinyin cards: nothing is checked, so "Good" is highlighted
  // and you choose.
  function showRecallCard(ask) {
    const { word } = current;
    const script = cardScript(word);
    if (ask === 'pinyin') {
      showAskedMeaning(word);
    }
    flows.recall.start({
      word,
      script,
      reading: readingOf(current.word),
      ask,
      // Which of the words written so is asked (the owner, 2026-10-25).
      showReading: ask === 'meaning' && hasSameCharacters(word, script),
      onReveal: () => offerGrades(GOOD, {}),
      onContinue: () => grade(suggested),
      backToCard: backToCard(),
      // Under the answer, the word's learning tip (cardTip.js); on a card in
      // the other script, its forms instead (addFormsTip).
      onAnswerShown: () => {
        const still = () => current && current.word === word && current.type === ask;
        if (ask === 'meaning') {
          addPartOfSpeech(word, still);
          addMeasureLine(word, script, still);
        }
        if (current.other) {
          addFormsTip(word, script, still);
        } else {
          addTip(word, script, still);
        }
      },
    });
  }

  // A grammar pattern's card (docs/grammar.md): one of its sentences to
  // build or complete, another each time. The answer is the grade, Good or
  // Again, saved at "Next card"; the sentence and why are shown first.
  async function showPatternCard() {
    const card = current;
    const { word } = card;
    const script = cardScript(word);
    const [patterns, reviews] = await Promise.all([loadPatterns().catch(() => []), getReviewsOfWord(word.id)]);
    if (current !== card) {
      return; // another card came up meanwhile
    }
    const pattern = patterns.find((each) => each.id === word.pattern);
    if (!pattern) {
      showRecallCard('meaning'); // a plain sentence, without the file
      return;
    }
    const known = knownFrom(data.words(), data.cards());
    const sentence = sentenceToAsk(pattern, reviews, known);
    const glosses = glossesFor(sentence, known);
    clearForGrammar();
    const showButtons = (...shown) => {
      gradeRow.replaceChildren(...shown);
      gradeRow.classList.remove('one', 'two', 'choice');
      gradeRow.classList.add(shown.length > 1 ? 'choice' : 'one');
      gradeRow.hidden = false;
    };
    const asked = askSentence(sentence, script, glosses, (answer) => {
      // Missed again and again: its page is offered first.
      const lost = !answer.right && missedLately(reviews, AGAIN);
      cardFace.replaceChildren(
        ...answerParts(sentence, script, glosses, answer, settings, tappableFor(pattern, tappableText)),
        ...(lost ? [anotherLook(script)] : [makeButton('link-button', t('grammar.readPage', { title: pattern.title[script] }), () => grammar.open(pattern))]),
      );
      offerGrades(answer.right ? GOOD : AGAIN, { asked: plain(sentence.traditional), chosen: answer.given.replaceAll('*', '') });
      // `suggested` is this card's grade; practice saves none.
      const next = makeButton(lost ? '' : 'primary', t('review.practiceNextCard'), () => grade(practicing ? GOOD : suggested));
      showButtons(...(lost ? [makeButton('primary', t('grammar.readThePage'), () => grammar.open(pattern))] : []), next);
      // Its text is the pattern's, not the learner's.
      editWordButton.hidden = true;
      gradeRow.querySelector('.primary').focus({ preventScroll: true });
    });
    cardFace.replaceChildren(...asked.face);
    const back = backToCard();
    if (back) {
      const arrow = faceArrow('recall-back-button', t('write.backToCard'), BACK);
      arrow.addEventListener('click', back);
      cardFace.append(arrow);
    }
    showButtons(...asked.buttons);
  }

  // A word with several readings (好 hǎo and hào, 得 dé, de and děi) is
  // several words, and the characters alone don't say which one a card asks
  // about: 好 answered hǎo on a tone card counted wrong for hào (the owner,
  // 2026-10-24). So tone and pinyin cards show the meaning above them, as
  // writing cards do (the owner chose it, 2026-10-25), always: the meaning
  // gives neither the tone nor the reading away. Its Chinese is left out,
  // as on a writing card, since CC-CEDICT writes readings there ("variant
  // of 好[hao3]").
  function showAskedMeaning(word) {
    meaningElement.classList.remove('with-sentence');
    fillWithoutChinese(meaningElement, word);
    labelMeaning(word);
  }

  // A meaning card shows the reading under the word only when another of
  // the learner's words is written with the same characters, which is when
  // it is needed: the reading would otherwise help recall the meaning.
  function hasSameCharacters(word, script) {
    return data.words().some((other) => other.id !== word.id && other[script] === word[script]);
  }

  // Puts the word's learning tip on the card's face once its note is there,
  // if the card is still the one it was for (`still()` says so). A word
  // without a note gets nothing.
  function addTip(word, script, still) {
    noteOf(word)
      .then((note) => {
        if (note && still()) {
          cardFace.classList.add('with-tip');
          cardFace.append(cardTip(note, script, openAbout, tappableText, settings));
          // The note's own "About this word" takes the place of the card's
          // (in Learn too, at a lesson's first look).
          cardAboutButton.hidden = true;
        }
      })
      .catch(() => {});
  }

  // Puts the word's measure words under the meaning on the card's face
  // (the owner, 2026-12-07: on a meaning card's answer and a new word's
  // first look, not on pinyin cards), once they are loaded, if the card is
  // still the one it was for. Right after the meaning, so above the tip
  // whichever comes first. A word with none gets nothing.
  function addMeasureLine(word, script, still) {
    measureLineFor(word, script)
      .then((line) => {
        const meaning = cardFace.querySelector('.face-meaning');
        if (line && meaning && still()) {
          line.classList.add('face-measure-words');
          meaning.after(line);
        }
      })
      .catch(() => {});
  }

  // On a card in the other script, under the answer: the changes the word
  // has and where else each is (answerTip in formsFlow.js), in place of its
  // learning note (the owner, 2026-11-09); the note if it has none to show.
  function addFormsTip(word, script, still) {
    ensureForms().then((loaded) => {
      if (!still()) {
        return;
      }
      const changes = loaded ? forms.changesToShow(word) : [];
      const tip = changes.length > 0 ? answerTip(word, changes, formsContext(word, forms, formsHelpers), openAbout) : null;
      if (!tip) {
        addTip(word, script, still);
        return;
      }
      cardFace.classList.add('with-tip');
      cardFace.append(tip);
      cardAboutButton.hidden = true;
    });
  }

  // Shows a tone, pinyin or meaning card for Free practice. Returns false if
  // the word can't have that kind of card. (Writing practice is handled by
  // main.js, since it works for any characters, not only words in the list.)
  function practice(word, type) {
    lookBack.leave();
    stopFlows();
    hideGrades();
    if (type === 'tone' && toneAnswersOf(word) === null) {
      return false;
    }
    practicing = true;
    current = { word, type, card: null };
    offerListen(false);
    lesson.end();
    showScriptFlag(word);
    showPartsFor(type);
    if (type === 'tone') {
      showToneCard();
    } else if (isPatternCard(word)) {
      showChoiceCard();
    } else {
      showRecallCard(type);
    }
    return true;
  }

  // ---- The lesson for a new word (lesson.js) ----
  //
  // In Learn, in a lesson repeated, and on a new writing card in Review.

  const lesson = createLesson({ ...elements, cardAboutButton }, {
    flows,
    settings,
    catalog,
    history,
    stopwatch,
    card: cardUp,
    showWritingCard,
    showStrip: () => learn.showStrip(),
    hidePill: () => learn.hidePill(),
    isLastWord: () => learn.isLastWord(),
    isTouched: () => tappedSinceArriving,
    onDone: () => learn.lessonDone(),
    onUnwritable(word) {
      noStrokeData(word);
      showNext();
    },
  });

  // The word on screen turned out to have no stroke data in the script it
  // was to be written in: it can't have a writing card there (cardCatalog.js).
  function noStrokeData(word) {
    catalog.markUnwritable(word, cardScript(word));
  }

  // "Next step", and a tap on the card's face; so it is at every step of
  // learning forms too (the last: shows the answer).
  lessonNextButton.addEventListener('click', () => {
    if (formsLesson.isUp()) {
      formsLesson.nextStep();
    } else if (lesson.isOn()) {
      lesson.next();
    }
  });
  cardFace.addEventListener('click', () => {
    if (formsLesson.isUp()) {
      formsLesson.nextStep();
    } else {
      lesson.tapped();
    }
  });

  // True once anything in Review or Learn has been tapped since the tab was
  // opened (see where a new word is first spoken). "pointerdown" comes for a
  // finger, a stylus and a mouse alike; `true` hears it before anything else.
  let tappedSinceArriving = false;
  for (const part of [studyArea, donePanel, typeElement.parentElement.parentElement]) {
    part.addEventListener(
      'pointerdown',
      () => {
        tappedSinceArriving = true;
      },
      true,
    );
  }

  // "I know this word": the lesson is skipped altogether. Each of the word's
  // cards that is still new is answered "Easy" (markedKnown in
  // cardManager.js), the word counts as learned, and the next one comes. In
  // the Learn tab the next word starts at once, without the pill, and takes
  // the known word's place among today's words (the strip): someone going
  // through a list they half know is not stopped by the summary every few
  // words. It still counts in "learned today".
  skipLessonButton.addEventListener('click', async () => {
    // Learning forms: "I can read this".
    if (formsLesson.isUp()) {
      formsLesson.known();
      return;
    }
    // (Not offered in a lesson repeated, which saves nothing.)
    if (!lesson.isOn() || !current || current.repeating) {
      return;
    }
    // Skipping isn't studying: the time so far is not kept.
    stopwatch.stop();
    if (current.learning) {
      learn.known();
      return;
    }
    // Off until it is saved, or a second tap would save its reviews twice.
    skipLessonButton.disabled = true;
    let known;
    try {
      known = await log.saveKnown(log.known(current.word, data.cardList()));
    } finally {
      skipLessonButton.disabled = false;
    }
    history.add(known.reviews);
    data.keep({ words: [known.word], cards: known.cards });
    stopFlows();
    lesson.end();
    showNext();
  });

  // ---- A grammar pattern among the new words (grammarLesson.js) ----

  const grammarLesson = createGrammarLesson(elements, {
    settings,
    data,
    log,
    history,
    stopwatch,
    pages: grammar,
    tappableText,
    openSetting: grammar.openSetting,
    openStartSetting: grammar.openStartSetting,
    words: () => learnDeckWords(),
    putUp(word) {
      current = { word, type: 'meaning', card: null, learning: true };
      screen.card();
      showScriptFlag(null);
    },
    clearFace: clearForGrammar,
    showStrip: () => learn.showStrip(),
    isLast: () => learn.isLastWord(),
    onDone: (word) => (grammarChoice.isChosen() ? grammarChoice.done(word) : learn.patternDone(word)),
    isLearning: () => active && mode === 'learn' && !formsLesson.isChosen(),
    showFirst() {
      if (!active || mode !== 'learn') {
        return;
      }
      const pattern = grammarLesson.ready(learnDeckWords());
      if (pattern && !grammarChoice.isChosen()) {
        learn.patternNow(pattern);
        return;
      }
      // With no page for the level chosen, grammar says so.
      grammarChoice.choose(true);
      showDeckChoice();
      showNext();
    },
  });

  // "Grammar" in Learn's deck chooser (grammarChoice.js).
  const grammarChoice = createGrammarChoice(elements, {
    settings,
    lesson: grammarLesson,
    words: learnDeckWords,
    isOpen: () => active && mode === 'learn',
    showEnd: (what) => learn.showEnd(what),
    setAtEnd(on) {
      atEnd = on;
    },
    goOn: showNext,
    noteStreak,
  });
  document.getElementById('grammar-list-button').addEventListener('click', () => grammar.openList());

  // The card's place for grammar: as tall as what is in it, the lines above
  // it for a word's meaning and reading put away (style.css).
  function clearForGrammar() {
    stopFlows();
    hideGrades();
    offerListen(false);
    showPartsFor('meaning');
    // The rows for writing and tones keep no room here: a page needs it.
    wordRow.hidden = true;
    statusRow.hidden = true;
    labeledWord = null;
    meaningElement.textContent = '';
    pinyinElement.hidden = true;
    pinyinButton.hidden = true;
    cardFace.classList.add('grammar');
  }

  // ---- Learning new words: the Learn tab, and a lesson repeated (learn.js) ----

  const learn = createLearn(elements, {
    screen,
    settings,
    catalog,
    data,
    history,
    log,
    stopwatch,
    lesson,
    grammar: grammarLesson,
    card: cardUp,
    isOpen: () => active && mode === 'learn',
    words: studyWords,
    studyDeck,
    goal: goalForToday,
    addingButtons,
    streakLines,
    showEnd,
    noStrokeData,
    openAbout,
    showWord,
    goOn: showNext,
    noteStreak,
    setAtEnd(on) {
      atEnd = on;
    },
  });

  // "Add words", which opens Decks (buttons for screen.end). With no words at
  // all, a ready-made level to start with comes first, as the main button,
  // with "Add my own words" and "Choose another level" (roadmap item 2; the
  // owner, 2026-10-19: someone who skipped the introduction is led from
  // here rather than left on an empty screen). main.js handles the taps.
  // main: false beside another main button (one a screen).
  function addingButtons(main = true) {
    const start = data.words().length === 0 ? startingLevel(settings) : null;
    return {
      addWords: { text: t(start ? 'review.addMyOwnWords' : 'review.addWordsButton'), main: main && !start },
      startLevel: start && t('review.startWith', { name: start.name }),
      otherLevel: Boolean(start),
    };
  }

  // In Review the same button opens Learn (main.js does that).
  // In Learn, "Learn 5 more" at the end of today's words starts another
  // sitting of that many.
  learnNextButton.addEventListener('click', () => {
    // The same tap opened Learn from the end of Review (main.js): its first
    // words come by themselves (activate).
    if (opening > 0) {
      return;
    }
    if (mode === 'learn' && formsLesson.isChosen()) {
      formsLesson.more();
    } else if (mode === 'learn' && grammarChoice.isChosen()) {
      grammarChoice.more();
    } else if (mode === 'learn') {
      learn.more();
    } else if (mode === 'lesson') {
      learn.repeat();
    }
  });

  // ---- Studying one deck ----

  // The deck chosen at the top of Learn, or null for all words (also if the
  // deck chosen has since been deleted).
  function studyDeck() {
    return data.decks().find((deck) => deck.id === settings.studyDeck) || null;
  }

  // What Review has, ticked at the top of it (the owner, 2026-11-10: as
  // many decks as wanted, and the cards in the other script with them):
  // { ids, other, deck }. ids: the decks ticked and those inside them, or
  // null for all words (also if every deck ticked has since been deleted);
  // other: true if the cards in the other script are ticked, of every word,
  // while the chooser offers them (otherOffered); deck: the one deck
  // ticked, else null. Worked out once for each choice and set of decks, as
  // Review asks for each word.
  let reviewChoiceKept = null;
  function reviewChoice() {
    const key = `${settings.reviewDecks.join('\n')}|${otherOffered}|${settings.otherScript}`;
    if (reviewChoiceKept?.key !== key || reviewChoiceKept.decks !== data.decks()) {
      const ticked = data.decks().filter((deck) => settings.reviewDecks.includes(deck.id));
      const ids = new Set(ticked.flatMap((deck) => [...deckWithInside(data.decks(), deck.id)]));
      const choice = {
        ids: ticked.length > 0 ? ids : null,
        other: otherOffered && settings.otherScript !== 'off' && settings.reviewDecks.includes(OTHER_CARDS_CHOICE),
        deck: ticked.length === 1 ? ticked[0] : null,
      };
      reviewChoiceKept = { key, decks: data.decks(), choice };
    }
    return reviewChoiceKept.choice;
  }

  // The words studied: all of them, or those in the chosen decks and the
  // decks inside them. A word in several decks still has one set of cards,
  // so this only narrows down which words come up.
  // While Review has the cards in the other script, all words: the forms
  // are learned across decks (studiedCardType leaves out the own cards of
  // words outside the decks).
  function studyWords() {
    const ids =
      mode === 'review'
        ? reviewChoice().other
          ? null
          : reviewChoice().ids
        : studyDeck() && deckWithInside(data.decks(), studyDeck().id);
    return ids ? data.words().filter((word) => isInDecks(word, ids)) : data.words();
  }

  // The words of the deck chosen in Learn, whatever is on screen: grammar
  // follows its level.
  function learnDeckWords() {
    const ids = studyDeck() && deckWithInside(data.decks(), studyDeck().id);
    return ids ? data.words().filter((word) => isInDecks(word, ids)) : data.words();
  }

  // The goal for new words a day: the deck's own, or the one in Settings
  // (also with several decks ticked in Review).
  function goalForToday() {
    return dailyGoal(mode === 'review' ? reviewChoice().deck : studyDeck(), settings.newWordsPerDay);
  }

  // The list of decks to choose from. With only the deck the app starts
  // with there is nothing to choose, and it is left out.
  // In Learn, the forms in the other script come first while there are some
  // (formsEntry); while they are learned the deck's picture in the corner is
  // the other script's first character, 简 or 繁 (the owner, 2026-11-09).
  // Then grammar (grammarChoice.js), with 文 (as in 文法) in the corner.
  // In Review, the cards in the other script come first in the same way
  // (otherCardsEntry), and the decks are ticked, as many as wanted: the
  // chooser is handed a list.
  function showDeckChoice() {
    const otherCards = otherCardsEntry();
    const formsEntry = mode === 'learn' ? formsLesson.chooserEntry() : null;
    const grammarEntry = mode === 'learn' ? grammarChoice.chooserEntry() : null;
    const entries = [formsEntry, grammarEntry, otherCards].filter(Boolean);
    otherOffered = otherCards !== null;
    const chosen =
      mode === 'review'
        ? settings.reviewDecks.filter((id) =>
            id === OTHER_CARDS_CHOICE ? otherOffered : data.decks().some((deck) => deck.id === id),
          )
        : formsLesson.isChosen() && formsEntry
          ? FORMS_CHOICE
          : grammarChoice.isChosen() && grammarEntry
            ? GRAMMAR_CHOICE
            : studyDeck()
              ? settings.studyDeck
              : '';
    deckChooser.show(data.decks(), chosen, settings.script, entries);
    // With one deck, grammar alone brings the chooser only once a pattern can
    // be learned: someone new has nothing to choose yet.
    const choice = data.decks().length >= 2 || entries.some((entry) => entry !== grammarEntry) || (grammarEntry !== null && grammarChoice.isWaiting());
    deckButton.hidden = !choice;
    deckTag.hidden = !choice;
    // (Empty otherwise, or it would be read as part of the deck's name.)
    const han = deckTag.querySelector('.deck-tag-han');
    const onForms = chosen === FORMS_CHOICE;
    const onGrammar = chosen === GRAMMAR_CHOICE;
    han.textContent = onGrammar ? '文' : !onForms ? '' : otherScriptName() === 'simplified' ? '简' : '繁';
    han.lang = langFor(onGrammar ? settings.script : otherScriptName());
    deckTag.classList.toggle('forms', onForms || onGrammar);
  }

  // Saving the setting has the next card worked out afresh (see refresh).
  // Today's words are the deck's: another deck starts afresh. So does Review,
  // as on opening it: it asks again how many cards to review, and practice
  // of the deck before ends (the owner, 2026-11-08: a card of the deck
  // came straight up instead).
  const deckChooser = createDeckChooser({
    buttons: [deckButton, deckTag],
    choose: (deckId) => {
      learn.newSitting();
      // Review: the list ticked, saved.
      if (Array.isArray(deckId)) {
        sitting = null;
        round.stop();
        settings.change('reviewDecks', deckId);
        return;
      }
      // The forms and grammar are no deck: chosen, Learn shows them; the
      // deck studied stays as it was.
      if (deckId === FORMS_CHOICE || deckId === GRAMMAR_CHOICE) {
        formsLesson.choose(deckId === FORMS_CHOICE);
        grammarChoice.choose(deckId === GRAMMAR_CHOICE);
        lesson.end();
        showDeckChoice();
        showNext();
        return;
      }
      if (formsLesson.isChosen() || grammarChoice.isChosen()) {
        formsLesson.choose(false);
        grammarChoice.choose(false);
        if (deckId === settings.studyDeck) {
          showDeckChoice();
          showNext();
          return;
        }
      }
      settings.change('studyDeck', deckId);
    },
    notes: dueNotes,
  });

  // The count after each row of Review's chooser (the owner, 2026-11-10:
  // only the cards in the other script had one, which looked odd): the
  // cards due now, new ones included, as for that entry, of the words of
  // each deck and the decks inside it, or of all words. Worked out as the
  // panel opens, not at every card.
  // In Learn, whether a grammar pattern is ready.
  function dueNotes() {
    if (mode === 'learn') {
      return new Map([[GRAMMAR_CHOICE, grammarChoice.note()]]);
    }
    if (mode !== 'review') {
      return null;
    }
    const plan = planSession(data.words(), data.cards(), Date.now(), {
      newWordsPerDay: settings.newWordsPerDay,
      enabledTypes: CARD_TYPES,
      catalog,
    });
    // Each word's cards count in each of its decks and the decks those are
    // inside, once each.
    const parentOf = new Map(data.decks().map((deck) => [deck.id, deck.parentId]));
    const byDeck = new Map();
    for (const word of data.words()) {
      const count = plan.cardsByWord.get(word.id);
      if (!count) {
        continue;
      }
      const reached = new Set();
      for (const deckId of word.decks || []) {
        for (let id = deckId; id && !reached.has(id); id = parentOf.get(id)) {
          reached.add(id);
        }
      }
      for (const id of reached) {
        byDeck.set(id, (byDeck.get(id) ?? 0) + count);
      }
    }
    const due = (count) => t('reviewOther.due', { count });
    return new Map([['', due(plan.dueCount + plan.newCardCount)], ...data.decks().map((deck) => [deck.id, due(byDeck.get(deck.id) ?? 0)])]);
  }


  // ---- Learning forms in the other script ----
  //
  // In Learn, chosen in the deck chooser (formsLesson.js).

  // The entry's ID in the deck chooser for the cards in the other script in
  // Review, and whether the chooser offers them (see "Reviewing the cards in
  // the other script").
  const OTHER_CARDS_CHOICE = '#other-cards';
  let otherOffered = false;
  // True once ensureForms has shown what was waiting for them: the word's
  // page may load them first, with the setting off (forPage in
  // otherScriptForms.js).
  let formsShown = false;

  // The other script of the deck as a whole (Settings), for its name.
  function otherScriptName() {
    return settings.script === 'traditional' ? 'simplified' : 'traditional';
  }

  // Loads what the changes are worked out from, once, with the setting on
  // (otherScriptForms.js); then shows what was waiting for it (the counts,
  // the chooser's entry). A promise for the forms, null with the setting off.
  function ensureForms() {
    if (settings.otherScript === 'off') {
      return Promise.resolve(null);
    }
    return forms.load().then(() => {
      const first = !formsShown;
      formsShown = true;
      if (first) {
        showDeckChoice();
        if (active && current === null && !lookBack.isOn()) {
          showNext();
        }
      }
      return forms;
    });
  }

  // What a card's forms need to be drawn (formsContext in formsFlow.js); a
  // meaning's Chinese in the script the word is shown in on the card.
  const formsHelpers = { readingOf, scriptOf: cardScript, open: (of) => showWord(of), tappable: tappableText };

  const formsLesson = createFormsLesson(
    { typeElement, countsElement, lessonNote, skipLessonButton, lessonNextButton, cardFace },
    {
      screen,
      settings,
      forms,
      data,
      history,
      log,
      stopwatch,
      helpers: formsHelpers,
      load: ensureForms,
      isOpen: () => active && mode === 'learn',
      putUp(word) {
        // ("Marked as known · Undo" from the words before is final now.)
        learn.hidePill();
        current = { word, type: 'meaning', card: null, learning: true, forms: true };
        stopwatch.start();
        screen.card();
        showScriptFlag(null);
      },
      clearFace(word) {
        stopFlows();
        hideGrades();
        offerListen(true);
        showPartsFor('meaning');
        // As at a new word's first look (lesson.js): the meaning and
        // reading above take their room, invisible, so that the card doesn't
        // move.
        labeledWord = null;
        meaningElement.textContent = word.definition;
        showPinyin();
        meaningElement.classList.add('ghost');
        pinyinElement.classList.add('ghost');
      },
      speak: speakCurrent,
      showEnd: learn.showEnd,
      setAtEnd(on) {
        atEnd = on;
      },
    },
  );

  // ---- Reviewing the cards in the other script ----
  //
  // The owner, 2026-11-09: Review's deck chooser has "简体字 cards" before
  // the decks, as Learn has the forms, while some of those cards exist.
  // Ticked, Review has the cards in the other script (otherCardsOf) of all
  // words, and the own cards only of the words in the decks ticked with it
  // (studiedCardType); none, ticked alone. Saved with the decks (the owner,
  // 2026-11-10).

  // The kinds of card Review plans: of a word's own, only those of words in
  // the decks ticked while the cards in the other script are ticked too.
  function studiedCardType(word, type) {
    if (mode === 'review') {
      const { ids, other } = reviewChoice();
      if (other && !(ids && isInDecks(word, ids))) {
        return false;
      }
    }
    return hasCardType(word, type);
  }

  // The chooser's entry for the cards in the other script, in Review while
  // some exist: { id, label, note, script, title, heading }, or null. The
  // note counts those due now, new ones included.
  function otherCardsEntry() {
    if (mode !== 'review' || settings.otherScript === 'off') {
      return null;
    }
    // Only the words with cards in the other script: the others add nothing
    // to this count, and planning every word took a third of a second at
    // each card on a tablet (the speed review, 2026-12-03). Sentences are
    // left out, so no word here holds another back (relatedWords).
    const withOther = data.words().filter((word) => !isSentence(word) && otherCardsOf(word)?.types.length > 0);
    if (withOther.length === 0) {
      return null;
    }
    const plan = planSession(withOther, data.cards(), Date.now(), {
      newWordsPerDay: goalForToday(),
      enabledTypes: CARD_TYPES,
      // The cards in the other script only.
      catalog: { ...catalog, hasCardType: () => false },
    });
    const other = otherScriptName();
    return {
      id: OTHER_CARDS_CHOICE,
      label: t(other === 'simplified' ? 'reviewOther.entrySimplified' : 'reviewOther.entryTraditional'),
      note: t('reviewOther.due', { count: plan.dueCount + plan.newCardCount }),
      script: other,
      title: t('reviewOther.chooserTitle'),
      heading: t('reviewOther.decks'),
    };
  }

  // ---- Choosing the next card ----

  // The script a word is shown in on the card up now: the other script on
  // a card of the word there (an entry with `other` from planSession), its
  // own everywhere else.
  function cardScript(word) {
    return current?.other && current.word.id === word.id ? current.script : scriptFor(word, settings);
  }

  // When the next card comes, for the summary at the end of Review.
  function describeWait(nextDueAt, now) {
    if (nextDueAt === null) {
      return t('review.nothingScheduled');
    }
    const minutes = Math.ceil((nextDueAt - now) / 60000);
    if (minutes <= 60) {
      return minutes <= 1 ? t('review.nextInAboutAMinute') : t('review.nextInMinutes', { count: minutes });
    }
    if (minutes < 12 * 60) {
      return t('review.nextInHours', { count: Math.round(minutes / 60) });
    }
    const when = formatDateTime(nextDueAt, {
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
    return t('review.nextAt', { when });
  }

  // The streak at an end: one line, or none.
  function streakLines(now) {
    const streak = settings.streaks ? streakLine(history.streak(now), streakGoal()) : '';
    return streak ? [endLine(streak, 'done-streak')] : [];
  }

  // The end of Review (UX review, 2026-10-17; the owner said yes to it): a
  // heading, how many cards were reviewed today, when the next comes and how
  // many more today and tomorrow, and the words waiting in Learn. A small
  // screen of its own, with room for more later (a streak, the rabbit).
  function doneSummary(plan, now, waiting) {
    const parts = [endHeading(t('review.allDone'))];
    if (plan.reviewedToday > 0) {
      parts.push(endLine(t('review.reviewedToday', { count: plan.reviewedToday })));
    }
    parts.push(...streakLines(now));
    const coming = [describeWait(plan.nextDueAt, now)];
    if (plan.laterToday > 1) {
      // The next card is one of those later today.
      coming.push(t('review.laterToday', { count: plan.laterToday - 1 }));
    }
    if (plan.tomorrow > 0) {
      coming.push(t('review.tomorrow', { count: plan.tomorrow }));
    }
    parts.push(endLine(coming.join(' · '), 'done-next'));
    // Cards are ready but kept back by another card of their word, which
    // looks like a fault with only a few words (the owner, 2026-10-20, after
    // tester 3).
    if (plan.nextHeldBack) {
      parts.push(endLine(t('review.keptApart'), 'done-why'));
    }
    if (waiting) {
      parts.push(endLine(waiting));
    }
    return parts;
  }

  // ---- How many cards to review this time ----
  //
  // Opening Review with many cards to do, a screen asks whether to review
  // all of them or a set number (tester 4, 2026-10-21; the owner chose a
  // screen of its own, which a setting switches off, 2026-10-22). With a
  // number, the kind of card counts ("Writing · 12/100") and Review stops
  // after that many cards graded, with "Keep going" for as many again; with
  // all, Review goes on as it did before the screen. The sitting lasts until
  // Review is left: opening it again asks again. Cards looked back at and
  // corrected don't count again.
  // { limit, done }: the number chosen (null for all) and the cards graded
  // since; null before anything is chosen.
  let sitting = null;

  function startSitting(limit) {
    sitting = { limit, done: 0 };
    showNext();
  }

  document.getElementById('review-more-button').addEventListener('click', () => {
    if (round.isOn()) {
      round.keepGoing();
    } else {
      startSitting(sitting.limit);
    }
  });

  // ---- Practice at the end of Review ----
  //
  // Which cards, in what order and until when: practiceRound.js. While it is
  // on, showNext asks it first.
  const round = createPracticeRound({
    screen,
    settings,
    history,
    words: studyWords,
    cards: () => data.cards(),
    catalog: reviewCatalog,
    putUp(card, place) {
      practicing = true;
      return putCardUp(card, () => showRoundLabel(place));
    },
    showAsk,
    showEnd,
    goOn: showNext,
  });
  document.getElementById('practice-round-button').addEventListener('click', () => round.start());
  document.getElementById('practice-all-button').addEventListener('click', () => round.startAll());
  document.getElementById('round-back-button').addEventListener('click', () => {
    round.stop();
    showNext();
  });

  // "Writing · practice 3/12" above the card, or where that would take two
  // lines and move the card down (a sentence's or a radical's on a phone),
  // "Practice · 3/12": the card itself shows its kind. Measured with Edit
  // beside it, which comes once the card is answered.
  function showRoundLabel({ number, count }) {
    typeElement.textContent = t('review.labelOfPractice', { label: labelFor(current.word, current.type), number, count });
    const editHidden = editWordButton.hidden;
    editWordButton.hidden = false;
    const range = document.createRange();
    range.selectNodeContents(typeElement);
    if (range.getClientRects().length > 1) {
      typeElement.textContent = t('review.labelOfPracticeShort', { number, count });
    }
    editWordButton.hidden = editHidden;
  }

  // "· 34 left" after the kind of card, this card included; 0 for none. Where
  // the line is short, the style sheet (.cards-left) leaves out "left", then
  // all of it, by letting it wrap out of sight: hence a place to wrap before
  // it (\u200b, of no width) and none between the dot and the number.
  function showCardsLeft(count) {
    cardsLeftElement.hidden = count === 0;
    cardsLeftElement.textContent = count === 0 ? '' : `\u200b\u00a0·\u00a0${t('review.cardsLeft', { count })}`;
  }

  // Works out what is next and puts it on screen.
  // Each call of showNext and of activate, counted, so that one which waited
  // can tell whether another came since.
  let showNextCalls = 0;
  let activations = 0;
  async function showNext() {
    showNextCalls += 1;
    clearTimeout(recheckTimer);
    lookBack.leave();
    if (!active) {
      return;
    }
    practicing = false;
    atEnd = false;
    stopFlows();
    lesson.end();
    grammarLesson.end();
    hideGrades();
    screen.between();
    meaningElement.textContent = '';
    pinyinElement.hidden = true;
    pinyinButton.hidden = true;
    showCardsLeft(0);
    if (round.isOn() && mode === 'review') {
      round.show();
      return;
    }
    if (mode === 'learn') {
      if (formsLesson.isChosen()) {
        formsLesson.show();
      } else if (grammarChoice.isChosen()) {
        grammarChoice.show();
      } else {
        learn.show();
      }
      return;
    }
    if (mode === 'lesson') {
      learn.repeat();
      return;
    }
    const now = Date.now();
    const studied = studyWords();
    const plan = planSession(studied, data.cards(), now, {
      newWordsPerDay: goalForToday(),
      // Every kind: hasCardType says which are switched on, since
      // sentences have settings of their own.
      enabledTypes: CARD_TYPES,
      catalog: reviewCatalog,
      beyondLeechBudget: history.beyondLeechBudget(),
    });
    const total = plan.dueCount + plan.newCardCount;
    // The chooser's count of cards in the other script, kept up to date.
    if (settings.otherScript !== 'off') {
      showDeckChoice();
    }
    const next = nextInReview({
      plan,
      sitting,
      askFirst: settings.reviewStart,
      smallestLimit: screen.smallestLimit,
      words: data.words().length,
      studied: studied.length,
    });
    if (next === 'ask') {
      countsElement.textContent = '';
      showAsk({
        total,
        heading: t('review.startCount', { count: total }),
        all: t('review.allButton'),
        choose: startSitting,
      });
      return;
    }
    // The end of Review shows the streak, which needs the reviews: just
    // after the app started, they may still be being read.
    if (settings.streaks && !history.isRead() && next !== 'card') {
      const asked = showNextCalls;
      await history.whenRead();
      if (asked !== showNextCalls || !active) {
        return; // showNext was called again meanwhile
      }
    }
    countsElement.textContent =
      t('review.counts', { due: plan.dueCount, new: plan.newCardCount }) +
      // Writing cards to be learned again after a change of script, or
      // cards of words from Anki that have no history there.
      (plan.newWordsLeftToday > 0
        ? ` · ${t(plan.fromAnki ? 'review.moreNewToday' : 'review.toWriteAgain', { count: plan.newWordsLeftToday })}`
        : '');
    // With no words at all the message below says it all (emptied, not
    // hidden: Learn fills the same line without showing it again).
    if (data.words().length === 0) {
      countsElement.textContent = '';
    }

    if (next !== 'card') {
      showReviewEnd(next, { plan, now, total });
      return;
    }
    // (Not asked, there being few: all of them.)
    sitting ??= { limit: null, done: 0 };

    // A writing card whose word has no stroke data is passed over before it
    // is shown. Found only once the card was up, its meaning flashed by at
    // every start of the app (the owner, 2026-11-10: 幇, a rare form of 幫
    // brought over from Skritter, long overdue and so always first).
    if (plan.next.type === 'writing') {
      const { word } = plan.next;
      const script = plan.next.other ? plan.next.script : scriptFor(word, settings);
      const text = isSentence(word) ? sentenceWriting(word, script, settings.sentenceWriting).text : word[script];
      const asked = showNextCalls;
      const writable = await flows.writing.canWrite(text, script);
      if (asked !== showNextCalls || !active) {
        return; // showNext was called again meanwhile
      }
      if (!writable) {
        catalog.markUnwritable(word, script);
        showNext();
        return;
      }
    }

    const card = plan.next;
    stopwatch.start();
    // With a set number of cards, which this one is: "Writing · 3/100". (On
    // the kind of card, since the counts line is put away while a card is
    // up; short, or a sentence's label takes two lines on a phone.)
    const label = () => {
      const kind = labelFor(card.word, card.type);
      typeElement.textContent = sitting.limit
        ? t('review.labelOfLimit', { label: kind, number: sitting.done + 1, limit: sitting.limit })
        : kind;
      // (Not beside a lesson's steps, which have the line.)
      showCardsLeft(settings.cardsLeft && !sitting.limit && !withLesson ? total : 0);
    };
    // A writing card that is new starts with its lesson, unless the word was
    // just taught in the Learn tab. (Not a sentence: tracing its characters
    // would teach little.) A writing card in the other script is new writing
    // too.
    const withLesson =
      card.type === 'writing' &&
      settings.lessons &&
      !card.card &&
      !isSentence(card.word) &&
      (card.other || !catalog.taughtInLearn(card.word, data.cards()));
    if ((await putCardUp(card, label, withLesson)) === false) {
      showNext();
    }
  }

  // Review with no card to show: `next` as nextInReview gives it.
  function showReviewEnd(next, { plan, now, total }) {
    // The end of Review after studying: the streak screen's moment.
    atEnd = next === 'allDone' || next === 'limitReached';
    if (next === 'limitReached') {
      showEnd({
        message: [
          endHeading(t('review.limitDoneHeading', { count: sitting.done })),
          endLine(t('review.stillToReview', { count: total })),
          ...streakLines(now),
        ],
        // Not "Learn new words": with cards still to do, keeping going is
        // the one main button here.
        buttons: {
          more: t('review.moreButton', { count: Math.min(sitting.limit, total) }),
          lookBack: lookBack.hasCards(),
        },
      });
      return;
    }
    // Words wait to be learned.
    const waiting = plan.waitingCount > 0 ? t('review.waitingInLearn', { count: plan.waitingCount }) : '';
    const message = {
      noWords: () => t('review.noWordsYet'),
      deckEmpty: () => t('review.deckEmpty'),
      nothingYet: () => `${t('review.nothingToReview')} ${waiting}`,
      allDone: () => doneSummary(plan, now, waiting),
    }[next]();
    const arriving = showEnd({
      message,
      // Review looks again every few seconds.
      keepIfSame: true,
      buttons: {
        // Learn is not in the menu (it is opened from a deck), so Review
        // offers the way there when words are waiting.
        learnNext: plan.waitingCount > 0 && t('review.learnNewWords'),
        learnForms: next !== 'noWords' && formsLesson.reviewButton(),
        lookBack: lookBack.hasCards(),
        // Practice once the cards are done, when there are cards.
        practiceRound: next === 'allDone' && round.startLabel(),
        ...(next === 'noWords' && addingButtons()),
      },
    });
    // As it comes up, not at each look again: the moment for the message
    // about keeping the words (storageMessage.js).
    if (arriving && next === 'allDone') {
      document.dispatchEvent(new CustomEvent('screen-shown', { detail: 'reviewDone' }));
    }
    // Cards come back after a few minutes, so keep checking.
    recheckTimer = setTimeout(showNext, RECHECK_MS);
  }

  // While Review or Learn is being opened (activate), waiting for the
  // changes asked for to be in place: it shows a card of its own from them.
  let opening = 0;

  // "I know this word" waiting for Undo is saved before the words are read
  // again, or what is read would bring the word back unlearned.
  data.beforeReading(() => learn.commitKnown());

  // Words, cards or decks changed elsewhere (studyData.js): the Decks tab, a
  // word's pop-up panel, an import, a sync. What the study log saved here
  // (`kept`) is already in place.
  data.onChange(async (notice) => {
    if (notice.kept) {
      return;
    }
    // The catalog's tone table, loaded with the words the first time
    // (cardCatalog.js); before it, no card can be planned.
    await catalog.load();
    showDeckChoice();
    if (notice.everything) {
      history.refresh(); // not waited for
    }
    ensureForms(); // not waited for
    // A word removed or renamed (gone under its old ID) is forgotten here
    // too, unless Review is being opened, which chooses its card afresh.
    if (opening === 0 && (notice.everything || notice.gone.length > 0)) {
      forgetGoneWords();
    }
  });

  return {
    // Shows Review. If the words are being read afresh just now (a word was
    // changed a moment ago), that is waited for, or the card shown would be
    // chosen from what was there before.
    //
    // newMode: 'review', 'learn' for the Learn tab, or 'lesson' for
    //          repeating `word`'s lesson ("Repeat lesson" on its page)
    //
    // forms: in Learn, the forms in the other script (Review's end has a
    // button for them, main.js)
    //
    // characters: in Review, weak characters to practice first, as
    // [{ word, type: 'writing', card: null, cue }] (the Words tab's
    // "Characters you miss in several words", weakChars.js; the owner,
    // 2026-12-10): a practice round of their own, nothing saved, then Review
    //
    // pattern: in Learn, the grammar pattern to learn ("Learn this pattern" on
    // its page); grammarIfNoWords: grammar if no word is waiting (the menu)
    async activate(newMode = 'review', { word = null, forms: onForms = false, characters = null, pattern = null, grammarIfNoWords = false } = {}) {
      activations += 1;
      active = true;
      mode = newMode;
      formsLesson.choose(mode === 'learn' && onForms);
      grammarChoice.choose(mode === 'learn' && pattern !== null, pattern);
      // The style sheet centers the kind of card in Learn (main.learning),
      // and in a lesson repeated, which looks the same.
      page.classList.toggle('learning', mode === 'learn' || mode === 'lesson');
      // A lesson repeated has no deck or counts: it is one word's.
      countsRow.hidden = mode === 'lesson';
      tappedSinceArriving = false;
      // Opening Learn starts today's words afresh.
      learn.reset(word);
      // Opening Review asks again how many cards to review.
      if (mode === 'review') {
        sitting = null;
      }
      // Leaving Review ends practice.
      round.stop();
      if (mode === 'review' && characters?.length > 0) {
        round.startCharacters(characters);
      }
      opening += 1;
      try {
        await data.settled();
        if (mode === 'learn') {
          await grammarLesson.load();
          if (grammarIfNoWords && learn.waiting() === 0) {
            grammarChoice.choose(true);
          }
        }
      } finally {
        opening -= 1;
      }
      showDeckChoice(); // the deck studied may have been chosen on its page
      const shown = showNext();
      // Back to studying the same study day, the streak screen not yet seen
      // (after the app was closed, say): now, before the next card.
      if (mode !== 'lesson') {
        if (history.isRead()) {
          showStreakIfWaiting();
        } else {
          // Just after the app started: once the reviews are read, unless
          // the card has been touched by then.
          const activated = activations;
          history.whenRead().then(() => {
            if (activated === activations && active && !tappedSinceArriving) {
              showStreakIfWaiting();
            }
          });
        }
      }
      if (mode === 'learn' && !formsLesson.isChosen() && !grammarChoice.isChosen()) {
        grammarLesson.introduceIfReady(learnDeckWords());
      }
      return shown;
    },

    // The streak screen if it is waiting, at a pause: when the menu is opened
    // (the owner, 2026-10-19). then: what to do once it is closed. True if
    // it was shown (and then will be done), false if not.
    showStreakIfWaiting,

    // How many words wait in Learn for the deck studied (the menu shows it).
    waitingToLearn() {
      return learn.waiting();
    },

    // Whether a grammar pattern can be learned now (the menu has Learn for it
    // with no word waiting). False until the texts are there (loadGrammar).
    grammarReady: () => grammarLesson.ready(learnDeckWords()) !== null,
    loadGrammar: () => grammarLesson.load(),

    // Leaves the page ready for Free practice, which uses the writing parts.
    deactivate() {
      lookBack.leave();
      screen.away();
      page.classList.remove('learning');
      countsRow.hidden = false;
      showNotice('');
      offerListen(false);
      active = false;
      practicing = false;
      round.stop();
      // The card is put away unanswered; its time is not kept.
      stopwatch.stop();
      clearTimeout(recheckTimer);
      stopFlows();
      formsLesson.choose(false);
      grammarChoice.choose(false);
      learn.hidePill();
      lesson.end();
      grammarLesson.end();
      showScriptFlag(null);
      showPartsFor('writing');
      hideGrades();
    },

    // Free practice of a tone, pinyin or meaning card. Call deactivate() first.
    practice,

    // Works out the next card afresh, e.g. after a setting changed.
    refresh() {
      learn.goalChanged();
      // The setting switched off while the forms were learned: back to words.
      if (settings.otherScript === 'off' && formsLesson.isChosen()) {
        formsLesson.choose(false);
      }
      grammarChoice.leaveIfOff();
      grammarLesson.load(); // not waited for (grammar may just be on)
      ensureForms();
      showDeckChoice(); // the deck studied may have been chosen elsewhere
      return showNext();
    },

    // After a sync brought changes in and the words were read again (main.js):
    // the counts and "How many cards?" are worked out again, if no card is
    // up. A card on screen stays, as the learner may be writing it
    // (docs/sync.md, "Never in the way"); the counts are put away behind it,
    // and the next card is chosen from the synced cards anyway.
    showSynced() {
      if (active && mode === 'review' && !round.isOn() && current === null && !lookBack.isOn()) {
        return showNext();
      }
    },
  };
}
