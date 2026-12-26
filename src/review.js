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
  getAllInParts,
  countAll,
  putAll,
  saveReview,
  saveKnown,
  startCardsOver,
  randomId,
  getSetting,
  setSetting,
  getReviewsOfWord,
} from './db.js';
import { traceAidFor, fillTraceAid, wordLinkFor, wordTipFor, fillWordLink, traceHowSpan, wordHowSpan, wordMeaningLine, ideaOf } from './leechHelp.js';
import { saveOwnCharTip, saveOwnWordTip } from './ownTips.js';
import { askOwnTip } from './ownTipDialog.js';
import { syllableAt } from './pinyinSyllables.js';
import { gradeOptions, gradeButtons, gradeFor, retrievability, AGAIN, GOOD, RELEARNING } from './scheduler.js';
import { deckWithInside, isInDecks, dailyGoal, startingLevel } from './decks.js';
import { createDeckChooser } from './deckChooser.js';
import {
  planSession,
  suggestGrade,
  judgeChar,
  formatInterval,
  nextToLearn,
  heldForGapWord,
  CARD_TYPES,
  startOfStudyDay,
  practiceCards,
  lastReviewOf,
} from './session.js';
import { describeReading } from './tones.js';
import { scriptFor, scriptFlagFor } from './words.js';
import { changedFields } from './wordRecord.js';
import { fillMixed, fillReading, langFor, fillWithoutChinese as fillMeaning } from './lang.js';
import { readingStyle, showReading } from './readingStyle.js';
import { loadPartsOfSpeech, partsOfSpeechLoaded, partOfSpeechLabel } from './partOfSpeechLabel.js';

// The button that shows the reading on a writing card, named by how readings
// are shown (readingStyle.js).
const PINYIN_BUTTON = {
  pinyin: 'review.pinyinButton',
  zhuyin: 'review.zhuyinButton',
  zhuyinPinyin: 'review.readingButton',
  pinyinZhuyin: 'review.readingButton',
};
import {
  isLeech,
  isLeechAnswered,
  sameWrongTones,
  pastMissedChars,
  lastMisses,
  lastMissOf,
  lapsesOf,
  charsOf,
  charResults,
  causeOfAnswer,
  leechesMissedToday,
  withinLeechBudget,
  countsTowardLeechBudget,
} from './leeches.js';
import { speak, hasSentenceRecording } from './speech.js';
import { createStudyLog } from './studyLog.js';
import { ask } from './confirm.js';
import { isSentence, sentenceWriting, learnedWhenAdded, shortForm } from './sentences.js';
import { isRadical } from './radicals.js';
import { cardTip } from './cardTip.js';
import { studyByDay, studyDays, streakAt, streakLine, studyDayKey } from './streak.js';
import { createStopwatch } from './timing.js';
import { showPastCard } from './pastCard.js';
import { freshTaps } from './freshTap.js';
import { t, formatDateTime } from './text.js';
import { FORMS_STEPS, changeShown, changedFace, elsewhereFace, readFace, summaryList, answerTip, formsContext } from './formsFlow.js';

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
//   traceRow, skipTraceButton, tracedRightButton, memoryOutlineButton, knownCharButton, traceLabel, traceTip
//   (tracing a leech), traceDialog,
//   traceExplainText, traceDialogTrace, traceDialogOff (its first pop-up),
//   showText(title, text) (a pop-up with a text in full: main.js's tell),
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
// forms: the learner's forms in the other script (otherScriptForms.js), for
//   learning them in Learn and the tip under a card in that script
// measureLineFor(word, script): a promise for the line of the word's
//   measure words, or null (wordPage.js), under the meaning of a meaning
//   card's answer and a new word's first look
//
// Returns { activate, deactivate, practice, refresh, ... }.
export function createReview(elements, flows, settings, editWord, showWord, noteOf, tappableText, streakScreen, catalog, data, forms, measureLineFor) {
  const {
    deckButton,
    deckTag,
    countsElement,
    typeElement,
    meaningElement,
    pinyinElement,
    pinyinButton,
    gradeRow,
    traceRow,
    skipTraceButton,
    tracedRightButton,
    memoryOutlineButton,
    knownCharButton,
    traceLabel,
    traceTip,
    traceDialog,
    traceExplainText,
    traceDialogTrace,
    traceDialogOff,
    showText,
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
    learnedPill,
    wordRow,
    statusRow,
    strokeCountElement,
    writingRow,
    writingButtons,
    cardFace,
    toneButtonRow,
    learnFormsButton,
    // Gives a promise for a text's dictionary entries (lookUp in
    // dictionary.js), fetching the dictionary the first time: for the
    // meanings in a leech's link (leechHelp.js).
    lookUp = async () => [],
  } = elements;

  // The words, cards and decks are read from `data` (studyData.js), the one
  // copy the whole app holds: data.words(), data.decks(), and data.cards(),
  // card ID → card for every card that has been studied. What the study log
  // saves is put there (data.keep); what changes elsewhere is told here
  // (data.onChange, below).
  //
  // When each review was made and of which card, for the streak (streak.js)
  // and the Progress tab (heldReviews, below): { id, cardId, wordId, time,
  // markedKnown, grade, duration }, the rest of each review left out.
  let reviewTimes = [];
  // The reviews are read after the first card is up (readReviews), since
  // choosing a card doesn't need them and the owner has 186,000: reading
  // them first left the writing area empty for seconds on a tablet
  // (2026-10-26). Until they are read the first time, the streak waits and
  // "What are tones?" is not offered.
  let reviewsRead = false;
  let reviewsReading = Promise.resolve();
  // The times of reviews saved while the reviews are being read, which the
  // reading may have missed; null when no reading is under way.
  let savedWhileReading = null;
  // The reviews grouped by study day as they were last read (readReviews),
  // so the first count after startup has only today's left to do: going
  // through all of them at once was a 1.3 s block at tablet speed (the
  // speed review, 2026-12-03). Used only on the study day it was read, when
  // the reviews held are still those read: { day, reviews, days }.
  let readDays = null;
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
    return t(isSentence(word) ? SENTENCE_LABELS[type] : isRadical(word) ? RADICAL_LABELS[type] : TYPE_LABELS[type]);
  }

  // Shows the parts of the study area that the given kind of card uses, and
  // hides the rest.
  function showPartsFor(type) {
    // A tip on the face belongs to the card it was put on (addTip).
    cardFace.classList.remove('with-tip');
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
    // Tracing a leech belongs to the card it was begun on.
    dropTracing();
    // Made invisible at a new word's first look (showLessonStep).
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
    // the area (traceIfLeech).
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
    gradesAway = Boolean(options || (practicing && round));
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

  // In a lesson's writing steps, once the word is written, Clear, Show
  // outline and Animate are put away and only the way on stays ("Next step"
  // or "Done"), with "Practice again" under it, as in Review once answered
  // (roadmap item 1, draft of 2026-10-18). Writing it again brings them back.
  function putToolsAway(away) {
    writingButtons.classList.toggle('tools-away', away);
    practiceAgainButton.hidden = !away;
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
    const tamed = !leech && isLeech(current.card, settings.leechLapses, lastMissOfCard(current.card));
    leechTag.hidden = !(leech || tamed);
    leechTag.classList.toggle('tamed', tamed);
    leechTag.textContent = t(tamed ? 'review.tamedTag' : 'review.leechTag');
  }

  // When each card was last forgotten (lastMisses in leeches.js), for
  // taming: worked out once from the reviews held, and again only when they
  // change (read afresh, one added, or one corrected). Null until the
  // reviews are first read: until then a card with enough lapses counts as a
  // leech, as before taming.
  let misses = null; // { from, count, byCard }
  function lastMissOfCard(card) {
    if (!reviewsRead || !card) {
      return null;
    }
    if (misses?.from !== reviewTimes || misses.count !== reviewTimes.length) {
      misses = { from: reviewTimes, count: reviewTimes.length, byCard: lastMisses(reviewTimes) };
    }
    return lastMissOf(card, misses.byCard);
  }

  // ---- The daily leech budget (leeches.js, the owner, 2026-12-10) ----
  //
  // Only writing leeches are counted and held back (countsTowardLeechBudget);
  // other kinds come in the usual order whatever the count.
  //
  // The leeches missed today, in order (leechesMissedToday): worked out from
  // the reviews held once, and again when they change or a new study day
  // begins. Until the reviews are first read, from the cards: those forgotten
  // today and not yet answered right again (a leech missed and then got
  // right earlier today is missed out until then, which only lets one more
  // through).
  let missedLeeches = null; // { from, count, day, ids }
  function leechesMissed() {
    const day = startOfStudyDay(Date.now());
    const isLeechCard = (id) => {
      const card = data.cards().get(id);
      return countsTowardLeechBudget(card) && lapsesOf(card) >= settings.leechLapses;
    };
    if (!reviewsRead) {
      return data
        .cardList()
        .filter(
          (card) =>
            countsTowardLeechBudget(card) &&
            card.fsrsState?.state === RELEARNING &&
            lastReviewOf(card) >= day &&
            lapsesOf(card) >= settings.leechLapses,
        )
        .sort((a, b) => lastReviewOf(a) - lastReviewOf(b))
        .map((card) => card.id);
    }
    if (missedLeeches?.from !== reviewTimes || missedLeeches.count !== reviewTimes.length || missedLeeches.day !== day) {
      missedLeeches = { from: reviewTimes, count: reviewTimes.length, day, ids: leechesMissedToday(reviewTimes, day, isLeechCard) };
    }
    return missedLeeches.ids;
  }
  // How many leeches are worked on a day, or null with the setting off.
  const leechLimit = () => (settings.leechBudget ? settings.leechesPerDay : null);
  // A function card → true if that card is a leech beyond today's budget:
  // it waits until the other cards are done (planSession) and isn't traced
  // (traceIfLeech). Made once for each plan, so the leeches missed today are
  // worked out once.
  function beyondLeechBudget() {
    const limit = leechLimit();
    const missed = limit === null ? [] : leechesMissed();
    if (limit === null || missed.length < limit) {
      return () => false;
    }
    return (card) =>
      countsTowardLeechBudget(card) &&
      isLeech(card, settings.leechLapses, lastMissOfCard(card)) &&
      !withinLeechBudget(card.id, missed, limit);
  }

  // What makes the writing leech just answered a leech (leechCause in
  // leeches.js): 'character', 'characters', 'word', 'mixed' or 'unclear';
  // null until the reviews are first read (then it is traced as one
  // character's, as before), or for a sentence. Each character's results
  // are worked out from the reviews held once, and again when they change.
  let heldResults = null; // { from, count, results }
  function causeOfCurrent(passedPerChar) {
    if (!reviewsRead || !current?.card) {
      return null;
    }
    if (heldResults?.from !== reviewTimes || heldResults.count !== reviewTimes.length) {
      heldResults = { from: reviewTimes, count: reviewTimes.length, results: charResults(reviewTimes, (id) => data.word(id)) };
    }
    return causeOfAnswer(
      current.card,
      current.word,
      passedPerChar,
      pastMissed,
      heldResults.results,
      data.cardList(),
      (id) => data.word(id),
      (card) => isLeech(card, settings.leechLapses, lastMissOfCard(card)),
      new Set(settings.knownChars || []),
    );
  }

  // ---- Tracing a leech's missed characters (leechHelp.js) ----
  //
  // A writing card that is a leech, answered with characters missed: before
  // the grades, each missed character is traced once over its outline, its
  // next stroke shown (wordFlow's trace), with a way to remember it over the
  // reading and the meaning (showTraceAid). Nothing is saved and the grade is
  // the one suggested before; "Skip tracing", in the grades' place, goes
  // straight to them. The setting `traceLeeches` (on by default) switches it
  // off; the first time, a pop-up says why it happens (explainTracingOnce).
  // The owner, 2026-12-01, from pictures (local/leech-mockups/).

  // Starts tracing if the card just written is a leech with characters
  // missed; result: as wordFlow's onWordDone gives it.
  function traceIfLeech(result) {
    if (!settings.traceLeeches || practicing || lesson !== null || current?.type !== 'writing') {
      return;
    }
    if (!isLeechAnswered(current.card, settings.leechLapses, lastMissOfCard(current.card), false, finishedAt.getTime())) {
      return;
    }
    // A leech beyond today's budget is answered like any card: tracing and
    // its way to remember it pay off when the card comes back in the same
    // sitting, which one beyond the budget doesn't (the owner, 2026-12-10).
    // The answer just given isn't saved yet, so it isn't among those missed.
    const limit = leechLimit();
    if (limit !== null && !withinLeechBudget(current.card.id, leechesMissed(), limit)) {
      return;
    }
    const shown = current;
    // Not one character's alone: the meanings of all its characters at once,
    // with the word's tip (the owner, 2026-12-04); a leech of the word is
    // not traced, since its characters are written well elsewhere.
    const cause = causeOfCurrent(result.passedPerChar);
    if (cause !== null && cause !== 'character') {
      showWordLink(shown);
      if (cause === 'word') {
        return;
      }
    }
    // Missed now, and missed before where the card's reviews say
    // (pastMissedChars): the characters that make it a leech.
    const missed = result.passedPerChar.flatMap((passed, index) =>
      passed === false && (pastMissed === null || pastMissed.has(index)) ? [index] : [],
    );
    // A character the learner said they know is not traced in a word of
    // several characters (the owner, 2026-12-08); in a word of one, the
    // character is the word, and is traced.
    const severalChars = result.passedPerChar.length > 1;
    const started = flows.writing.trace(missed, {
      leaveOut: severalChars ? new Set(settings.knownChars || []) : null,
      onChar: (char, index) => {
        showTraceAid(char, shown, index);
        if (flows.writing.tracingPhase() === 'memory') {
          showMemoryOutline(false);
          return;
        }
        showTracedRight(char, shown);
        showKnownChar(char, shown, severalChars);
      },
      onCount: (number, total) => {
        const key = flows.writing.tracingPhase() === 'memory' ? 'review.memoryCount' : 'review.traceCount';
        traceLabel.textContent = t(key, { number, total });
      },
      onPhase: () => showTraceRow('memory'),
      onDone: () => {
        if (current === shown) {
          endTracing();
        }
      },
    });
    if (!started) {
      return;
    }
    // The grades and "Practice again" wait; "Skip tracing" in the grades'
    // place. "About this word" stays on the area's edge, for a look at the
    // word while tracing (the owner, 2026-12-04).
    gradeRow.hidden = true;
    practiceAgainButton.hidden = true;
    showCardAbout();
    showTraceRow('trace');
    traceRow.hidden = false;
    showTracingFrame(true);
    explainTracingOnce();
  }

  // The writing area framed in the leech's red, "Leech · trace 1 of 2" set
  // into its top edge (style.css, .tracing), fading in quickly so the switch
  // from the word as written isn't sudden (the owner, 2026-12-01, from
  // pictures: local/leech-mockups/retrace-*).
  function showTracingFrame(shown) {
    studyArea.classList.toggle('tracing', shown);
    traceLabel.hidden = !shown;
  }

  // "✓ I wrote 大 right": the character traced was written right after all,
  // only judged missed (messy strokes); it is marked right, as by a tap on
  // its box, and traced no more. Also the way out for a word of one
  // character, which has no box.
  function showTracedRight(char, shown) {
    const mark = document.createElement('span');
    mark.className = 'verdict-mark';
    mark.setAttribute('aria-hidden', 'true');
    mark.textContent = '✓ ';
    const text = document.createElement('span');
    fillMixed(text, t('review.tracedRight', { char }), cardScript(shown.word));
    tracedRightButton.replaceChildren(mark, text);
  }

  tracedRightButton.addEventListener('click', () => flows.writing.markTracedRight());

  // The row under the area while tracing ('trace': "I wrote 大 right",
  // "Skip tracing") or writing the traced characters from memory after it
  // ('memory': "Show outline", "Skip"; the owner, 2026-12-10). The line
  // above them says why; while tracing a word of several characters, "I
  // know 大" takes its place (showKnownChar).
  function showTraceRow(phase) {
    const memory = phase === 'memory';
    tracedRightButton.hidden = memory;
    memoryOutlineButton.hidden = !memory;
    const why = traceRow.querySelector('.trace-why');
    why.textContent = t(memory ? 'review.memoryWhy' : 'review.traceWhy');
    if (memory) {
      knownCharButton.hidden = true;
      why.hidden = false;
    }
    skipTraceButton.textContent = t(memory ? 'review.skipMemory' : 'review.skipTracing');
  }

  // "Show outline" while writing from memory: a look, after which the
  // character is written again until it is written without one (the owner,
  // 2026-12-10; wordFlow.js). shown: whether the outline is on now.
  function showMemoryOutline(shown) {
    memoryOutlineButton.textContent = t(shown ? 'write.hideOutline' : 'study.outlineButton');
  }

  memoryOutlineButton.addEventListener('click', () => showMemoryOutline(flows.writing.toggleOutline()));

  // "I know 大: don't trace it again" (the owner, 2026-12-08, draft A of
  // local/drafts-2026-12-08/): in the trace row, for a word of several
  // characters. The character joins the setting knownChars: never traced
  // again in a word of several characters, and counted as written well in
  // finding what makes a leech (howCharDoes in leeches.js). Undone on the
  // character's own page. The verdict and the grade stay as they were.
  // It takes the place of "Tracing what you missed helps a leech stick."
  // (said by the first tracing's pop-up too), so the row stays as tall and
  // fits under the writing area on a small phone.
  function showKnownChar(char, shown, severalChars) {
    knownCharButton.hidden = !severalChars;
    traceRow.querySelector('.trace-why').hidden = severalChars;
    if (severalChars) {
      fillMixed(knownCharButton, t('review.knowChar', { char }), cardScript(shown.word));
    }
  }

  knownCharButton.addEventListener('click', async () => {
    const char = flows.writing.tracedChar();
    if (!char) {
      return;
    }
    const known = settings.knownChars || [];
    if (!known.includes(char)) {
      await settings.change('knownChars', [...known, char], { quiet: true });
    }
    flows.writing.skipChar(char);
  });

  // Tracing is over: the grades as they were offered.
  function endTracing() {
    traceRow.hidden = true;
    showTracingFrame(false);
    if (wordLink?.shown === current) {
      wordLink.tracing = null;
      placeWordLink();
    } else {
      hideTraceAid();
    }
    if (options) {
      gradeRow.hidden = false;
      practiceAgainButton.hidden = false;
      showCardAbout();
    }
  }

  skipTraceButton.addEventListener('click', () => flows.writing.stopTracing());

  // Tracing left behind without being finished (the card graded by a key,
  // or another card shown): only what is on screen is put away.
  function dropTracing() {
    traceRow.hidden = true;
    showTracingFrame(false);
    wordLink = null;
    hideTraceAid();
    flows.writing.dropTracing();
  }

  // The way to remember the character traced, laid over the room of the
  // reading and the meaning, from under the card's top line, so that
  // nothing moves (style.css, .trace-tip). First the character's own reading
  // and meaning ("尊 zūn to honor, to respect, to venerate"; fillTraceAid);
  // where there is no meaning, the word's reading stays as the first line
  // if the tip fits beside it (the owner, 2026-12-01). Too long, it is cut,
  // and a tap shows it all, with the character's whole definition.
  let traceAidShown = null; // { char, aid, script, reading } while shown
  async function showTraceAid(char, shown, index) {
    const aid = await traceAidFor(char);
    if (current !== shown || !flows.writing.isTracing()) {
      return;
    }
    const script = cardScript(shown.word);
    // Written from memory after tracing: the character out of sight, and no
    // way to remember it (the owner, 2026-12-10).
    const memory = flows.writing.tracingPhase() === 'memory';
    // ✎, to write one's own way to remember it; not while it is written
    // from memory, when no way to remember it is shown.
    const onEdit = memory ? null : () => editCharTip(char, shown, index, aid);
    // A word with its link: the link, this character marked in it.
    if (wordLink?.shown === shown) {
      wordLink.tracing = { index, memory, how: memory ? null : traceHowSpan(aid, char, script, tappableText, onEdit) };
      placeWordLink();
      return;
    }
    if (memory && !aid.meaning) {
      hideTraceAid();
      return;
    }
    // The character's syllable in the word's reading, where they match.
    const chars = Array.from(shown.word[script]).filter((each) => each.trim() !== '');
    const syllable = chars[index] === char ? syllableAt(readingOf(shown.word).primary, chars, index) : null;
    traceAidShown = { char, aid, script, reading: syllable ? showReading(syllable) : null, memory, onEdit };
    placeTraceAid();
  }

  // ✎ beside the way to remember a traced character: the learner writes
  // their own (ownTipDialog.js, the owner, 2026-12-10), shown from then on
  // in place of the tip. Saved only if it is theirs (ownTips.js): not an
  // empty box, nor the tip copied in unchanged.
  async function editCharTip(char, shown, index, aid) {
    const script = cardScript(shown.word);
    const idea = ideaOf(aid, char, script);
    const text = await askOwnTip({ name: char, script, idea, current: aid.own });
    if (text === null || !(await saveOwnCharTip(char, text, idea))) {
      return;
    }
    // Shown with it at once, if still tracing that character.
    if (current === shown && flows.writing.isTracing() && flows.writing.tracedChar() === char) {
      showTraceAid(char, shown, index);
    }
  }

  // ✎ beside the word's tip under its link: the learner's own for the word,
  // kept on the word record (ownTip). The card's copy of the word is
  // replaced by the one saved, or a later save of it (a leech suspended
  // when graded) would lose the tip.
  async function editWordTip(shown, tip) {
    const script = cardScript(shown.word);
    const text = await askOwnTip({ name: shown.word[script], script, idea: tip || '', current: shown.word.ownTip || '' });
    if (text === null) {
      return;
    }
    const saved = await saveOwnWordTip(shown.word, text, tip || '');
    if (!saved) {
      return;
    }
    shown.word = saved;
    keepWord(saved);
    if (wordLink?.shown === shown) {
      placeWordLink();
    }
  }

  function placeTraceAid() {
    if (!traceAidShown) {
      return;
    }
    const { char, aid, script, reading: charReading, link, memory, onEdit } = traceAidShown;
    const text = document.createElement('p');
    text.className = 'trace-tip-text';
    if (link) {
      fillWordLink(text, link.parts, script, { current: link.current, hidden: link.hidden, how: link.how, meaning: link.meaning, showSyllable: showReading, tappable: tappableText });
    } else {
      // Its Chinese can be tapped for the popup, as in a learning note (the
      // owner, 2026-12-08).
      fillTraceAid(text, aid, char, script, charReading, tappableText, { memory, onEdit });
    }
    // The room: from under the card's top line to the bottom of the meaning
    // and the reading, whichever is lower.
    traceTip.hidden = false;
    traceTip.replaceChildren(text);
    const header = traceTip.parentElement.getBoundingClientRect();
    const typeRow = typeElement.parentElement.getBoundingClientRect();
    const gap = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--space-tiny')) || 4;
    const top = typeRow.bottom + gap;
    const bottom = Math.max(
      ...[pinyinElement, meaningElement].filter((element) => !element.hidden).map((element) => element.getBoundingClientRect().bottom),
    );
    const room = bottom - top;
    traceTip.style.top = `${top - header.top}px`;
    traceTip.style.height = `${room}px`;
    // How many lines the text takes in full, and how many fit.
    text.style.setProperty('--trace-lines', 'none');
    const lineHeight = parseFloat(getComputedStyle(text).lineHeight);
    const needed = Math.round(text.getBoundingClientRect().height / lineHeight);
    // The word's reading above, where the character's own isn't given.
    let reading = null;
    if (!link && !aid.meaning && !pinyinElement.hidden && pinyinElement.textContent !== '') {
      reading = pinyinElement.cloneNode(true);
      reading.removeAttribute('id');
      // From the second character traced on, the reading line is already
      // made invisible below (ghost): the copy must not be.
      reading.classList.remove('ghost');
      traceTip.prepend(reading);
    }
    const besideReading = reading ? Math.floor((room - reading.getBoundingClientRect().height - gap) / lineHeight) : 0;
    let lines;
    if (reading && needed <= besideReading) {
      lines = needed;
    } else {
      reading?.remove();
      lines = Math.max(1, Math.floor(room / lineHeight));
    }
    text.style.setProperty('--trace-lines', String(lines));
    // Cut: a tap shows it all, as on a long meaning (clamp.js).
    const cut = needed > lines;
    text.classList.toggle('has-more', cut);
    if (cut) {
      text.tabIndex = 0;
      text.setAttribute('role', 'button');
      text.setAttribute('aria-description', t('common.showsAll'));
      // In full: the character's reading and whole definition on a line,
      // the way to remember it on the next. Without ✎, which is no text.
      const withoutEdit = (element) => {
        if (!element) {
          return '';
        }
        const copy = element.cloneNode(true);
        copy.querySelectorAll('.own-tip-edit').forEach((button) => button.remove());
        return copy.textContent.trim();
      };
      const how = withoutEdit(text.querySelector('.trace-how'));
      const full = link
        ? [[...text.querySelectorAll('.link-part')].map((part) => part.textContent).join(' · '), how]
            .filter(Boolean)
            .join('\n')
        : aid.meaning
          ? [[charReading, aid.definition].filter(Boolean).join(' '), how].filter(Boolean).join('\n')
          : withoutEdit(text);
      // Not titled with the character while it is written from memory.
      const title = memory || (link && link.hidden !== null) ? t('write.fromMemory') : char;
      // (A tap on one of its words opens that word's popup instead.)
      text.addEventListener('click', (event) => {
        if (!event.target.closest('button')) {
          showText(title, full);
        }
      });
      text.addEventListener('keydown', (event) => {
        if ((event.key === 'Enter' || event.key === ' ') && !event.target.closest('button')) {
          event.preventDefault();
          showText(title, full);
        }
      });
    }
    pinyinElement.classList.add('ghost');
    meaningElement.classList.add('ghost');
  }

  // Placed again when the screen turns or the window changes size.
  window.addEventListener('resize', () => requestAnimationFrame(placeTraceAid));

  // The word's link (leechHelp.js), for a writing leech that is not one
  // character's alone: its characters' readings and meanings side by side,
  // in the same place as a traced character's aid. While a character is
  // traced, that character is marked and its way to remember it is under
  // the link; otherwise, before and after tracing, or for a leech of the
  // word, the word's tip, where it has one. It stays with the grades until
  // the next card (dropTracing). The meanings come from the dictionary,
  // fetched the first time (a moment, once).
  let wordLink = null; // { shown, parts, tip, tracing: { index, how } or null }
  async function showWordLink(shown) {
    wordLink = { shown, parts: null, tip: null, tracing: null };
    const script = cardScript(shown.word);
    const chars = charsOf(shown.word, script);
    const [parts, tip] = await Promise.all([
      wordLinkFor(chars, readingOf(shown.word).primary, lookUp, shown.word.id),
      wordTipFor(shown.word.id, chars),
    ]);
    if (wordLink?.shown !== shown || current !== shown) {
      return;
    }
    wordLink.parts = parts;
    wordLink.tip = tip;
    placeWordLink();
  }

  function placeWordLink() {
    if (!wordLink?.parts) {
      return;
    }
    const { shown, parts, tip, tracing } = wordLink;
    const script = cardScript(shown.word);
    // Not tracing: the word's own way to remember it, the learner's or its
    // tip, with ✎ to write one's own.
    const wordHow = tracing
      ? null
      : wordHowSpan({
          tip,
          own: shown.word.ownTip || '',
          name: shown.word[script],
          script,
          tappable: tappableText,
          onEdit: () => editWordTip(shown, tip),
        });
    traceAidShown = {
      char: shown.word[script],
      script,
      aid: null,
      reading: null,
      link: {
        parts,
        current: tracing?.index ?? null,
        hidden: tracing?.memory ? tracing.index : null,
        how: tracing ? tracing.how : wordHow,
        meaning: wordMeaningLine(shown.word.definition),
      },
    };
    placeTraceAid();
  }

  function hideTraceAid() {
    if (!traceAidShown && traceTip.hidden) {
      return;
    }
    traceAidShown = null;
    traceTip.hidden = true;
    traceTip.replaceChildren();
    pinyinElement.classList.remove('ghost');
    meaningElement.classList.remove('ghost');
  }

  // The first time a leech is traced, a pop-up says why, with a way to
  // switch it off (the owner, 2026-12-01: "Turn tracing off", over a way to
  // Settings). Once seen it is not shown again, on any device: a setting
  // like any other, combined with the others (merge.js).
  async function explainTracingOnce() {
    if (await getSetting('leechTraceExplained', false)) {
      return;
    }
    await setSetting('leechTraceExplained', true);
    const { word, card } = current;
    traceExplainText.replaceChildren();
    fillMixed(
      traceExplainText,
      t('trace.explain', { word: word[cardScript(word)], count: lapsesOf(card) }),
      cardScript(word),
    );
    traceDialog.showModal();
  }

  traceDialogTrace.addEventListener('click', () => traceDialog.close());
  traceDialogOff.addEventListener('click', async () => {
    traceDialog.close();
    flows.writing.stopTracing();
    // Quietly: a refresh would start the word just written over (it did,
    // found 2026-12-01). Settings shows it off when next opened.
    await settings.change('traceLeeches', false, { quiet: true });
  });

  // True if the card on screen, as just answered, is a leech: a tamed one
  // answered wrong is one again, and one answered right a week after it was
  // last forgotten is tamed by this answer (leeches.js). Only writing and
  // tone cards are judged by the app; a meaning or pinyin card's answer is
  // the learner's to grade, so it goes by the card as it was.
  function leechAnswered() {
    const judged = current.type === 'writing' || current.type === 'tone';
    return isLeechAnswered(
      current.card,
      settings.leechLapses,
      lastMissOfCard(current.card),
      judged && suggested !== null ? suggested !== AGAIN : null,
      finishedAt ? finishedAt.getTime() : Date.now(),
    );
  }
  leechTag.addEventListener('click', () => openAbout());

  // ---- Hearing the word ----

  // ---- Focus ----
  //
  // While a card is up, the name in the top bar and the line with the deck
  // and the counts are put away (the style sheet does it, for main.focused),
  // so that the writing area has their room; the menu button stays in the
  // corner. Between cards, and when there is nothing to study, they are there.
  const page = document.querySelector('main');
  function setFocus(on) {
    page.classList.toggle('focused', on);
  }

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

  // With sound playing by itself, a word being learned is spoken whenever a
  // step of its lesson is finished: its tones given, the word written.
  function speakAfterStep() {
    if (settings.sound === 'auto') {
      speakCurrent();
    }
  }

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
  // In Learn's lessons the same link, at every step (the owner, 2026-11-23,
  // from mockups: "About" beside "I know this word" was tapped by mistake
  // for it, the two moving between steps). True while a lesson in Learn
  // wants it; showLessonStep sets it, endLesson clears it.
  let lessonAboutWanted = false;
  // Puts it in place for the step on screen: over the writing area's bottom
  // edge, or in the card's face. A face is built again within a step (a tone
  // card's next character, a sentence read and turned), which takes the link
  // out with the rest; the watcher below brings it back. Appended only when
  // not there already, as appending is itself a change the watcher sees.
  function placeLessonAbout() {
    if (!lessonAboutWanted || !current) {
      return;
    }
    cardAboutButton.textContent = t(isSentence(current.word) ? 'review.aboutSentence' : 'study.cardAboutButton');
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
  const lessonAboutWatcher = new MutationObserver(placeLessonAbout);
  lessonAboutWatcher.observe(cardFace, { childList: true, attributes: true, attributeFilter: ['hidden'] });
  lessonAboutWatcher.observe(writingRow, { attributes: true, attributeFilter: ['hidden'] });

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
    const past = lookingBack !== null ? graded[lookingBack] : null;
    const manageable = () => current === shown && Boolean(options || (past && lookingBack !== null));
    // Free practice has no card of its own to manage, and a card already
    // graded is done with, unless looked back at.
    const thisCard = practicing || !manageable()
      ? null
      : {
          wordId: word.id,
          // Without "· 1 back".
          label: past ? labelFor(word, type) : typeElement.textContent,
          // On a leech, what that is and where leeches are listed.
          facts: isLeech(card, settings.leechLapses, lastMissOfCard(card))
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
            leavePast();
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
            });
            if (!confirmed || !manageable()) {
              return false;
            }
            options = null;
            // Its review can't be corrected once the card is gone.
            graded = graded.filter((entry) => entry !== past);
            await startOver(word, type);
            leavePast();
            showNotice(t('review.startedOver', { kind: kindName(type), word: word[cardScript(word)] }));
            return true;
          },
        };
    // From a card in the other script, its forms on the page are unfolded.
    showWord(word, thisCard, { formsOpen: Boolean(shown.other) });
  }

  // After Suspend or Start over: the card left when looking back, if any,
  // otherwise the next card.
  function leavePast() {
    if (lookingBack !== null && left) {
      bringBack(left);
      return;
    }
    lookingBack = null;
    left = null;
    showNext();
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
    const pastGone = graded.some((entry) => !present.has(entry.word.id)) || (left && !present.has(left.card.current.word.id));
    graded = graded.filter((entry) => present.has(entry.word.id));
    if (round) {
      const rest = round.cards.slice(round.done).filter((entry) => present.has(entry.word.id));
      round.cards = [...round.cards.slice(0, round.done), ...rest];
    }
    const learnedBefore = batch?.ids.length;
    if (batch) {
      batch.ids = batch.ids.filter((id) => present.has(id));
    }
    // Learn's summary of today's words (no card up): drawn again without the
    // gone word. The sitting shrinks by as many words, so the summary stays
    // a summary rather than starting a word to make up the number.
    const removedFromBatch = batch ? learnedBefore - batch.ids.length : 0;
    if (active && !current && mode === 'learn' && !learningForms && removedFromBatch > 0 && page.classList.contains('learn-summary')) {
      batch.size = Math.max(0, batch.size - removedFromBatch);
      showNextToLearn();
      return;
    }
    if (!active || !current || current.repeating) {
      return;
    }
    if (!present.has(current.word.id) || (lookingBack !== null && pastGone)) {
      showNext();
    } else if (batch && batch.ids.length !== learnedBefore) {
      showStrip();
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
      if (round) {
        // In practice at the end of Review: on to the next card, once (not
        // again for a double tap, which finds the button put away).
        if (!gradeRow.hidden) {
          hideGrades();
          round.done += 1;
          showNext();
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
    const chosen = options[value];
    options = null;
    const duration = stopwatch.stop();
    const { word, type, card } = current;
    // Saved, with the card suspended if it became a leech (studyLog.js).
    const { card: newCard, review, suspended } = await log.record({
      word,
      type,
      card,
      other: Boolean(current.other),
      script: current.script,
      grade: value,
      outcome: chosen,
      suggestedGrade: suggested,
      time: finishedAt.getTime(),
      duration,
      details: answerDetails,
    });
    if (sitting) {
      sitting.done += 1;
    }
    data.keep({ cards: [newCard] });
    noteReviews([review]);
    remember({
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

  // ---- Looking back at cards already graded ----
  //
  // The ‹ arrow on a card goes back to the cards graded before it in this
  // sitting of Review, the newest first, up to
  // LOOK_BACK_LIMIT (the owner, 2026-10-21: "the last 10 or so cards I've
  // studied should be able to be kept and I should be able to go back and
  // change my grading"). One looked back at shows how it was answered
  // (pastCard.js; a writing card with your raw input), with the grades
  // under it and the grade given pressed.
  //
  // Another grade, or on a writing card a character's verdict changed (the
  // grade then becomes the one suggested), corrects the review: it is saved
  // again under its own ID and time, and the card's schedule worked out
  // again from the card as it was before (`cardBefore`), as if that had been
  // the answer at the time. It is the one change ever made to a review once
  // saved (the owner: "this is a correction, not an addition"). Combining
  // backups is not affected: no other device can have the review yet.
  // Only while the card has not been graded again since (an Again card that
  // came back): then its grade stays.
  //
  // ›, a tap on the face, or a grade goes on: to the card after, and from
  // the newest back to the card left, as it was left (setAside): a
  // character half written, tones given, an answer shown and its grades
  // (the owner, 2026-10-31: "it shouldn't wipe and it shouldn't ask"). From
  // the end of Review, back to the end. Kept in memory only, for as long as
  // the page is open.
  const LOOK_BACK_LIMIT = 10;
  // A tap on the face goes on only with a touch begun after the card looked
  // back at came up, not the one that brought it (freshTap.js).
  const pastTaps = freshTaps(cardFace);
  // { word, type, script, cardBefore, card, review, drawings, withSentence },
  // oldest first.
  let graded = [];
  // Which of them is on screen, or null.
  let lookingBack = null;
  // The card ‹ was tapped on, set aside to come back to (setAside), or null.
  let left = null;
  // At the end of Review, where there is no card to tap ‹ on.
  const lookBackButton = document.getElementById('look-back-button');
  lookBackButton.addEventListener('click', () => {
    left = null;
    lookBackAt(graded.length - 1);
  });

  function remember(entry) {
    graded = [...graded, entry].slice(-LOOK_BACK_LIMIT);
  }

  // For the card about to be shown: going back to the cards before, or null
  // where there is none, and not in a lesson, Free practice or Learn.
  function backToCard() {
    return mode === 'review' && !practicing && lesson === null && graded.length > 0
      ? () => {
          left = setAside();
          lookBackAt(graded.length - 1);
        }
      : null;
  }

  // The parts of the study area whose contents looking back replaces, and
  // those it only shows or hides. The writing area is in writingRow, which
  // is only hidden, so a character half written stays as it is, Hanzi
  // Writer and all.
  const refilledParts = [typeElement, meaningElement, pinyinElement, cardFace, gradeRow, noticeElement, scriptFlag];
  const hiddenParts = [
    pinyinButton, wordRow, statusRow, writingRow, writingButtons, toneButtonRow, practiceAgainButton,
    verdictRow, strokeCountElement, editWordButton, leechTag, cardAboutButton, listenButton, studyArea,
  ];

  // Sets the card on screen aside as it is, for bringBack: what it was
  // answered and its grades, and its parts of the page themselves (the same
  // elements, moved out, so that what listens to them still does). The tone
  // and recall flows keep their card meanwhile, ignoring taps (pause).
  function setAside() {
    flows.tone.pause();
    flows.recall.pause();
    // Its time stops while away, and goes on when it is back.
    stopwatch.pause();
    return {
      card: { current, options, finishedAt, suggested, answerDetails, gradesAway },
      practiceAgainText: practiceAgainButton.textContent,
      contents: refilledParts.map((element) => ({ element, nodes: [...element.childNodes], className: element.className, hidden: element.hidden })),
      shown: hiddenParts.map((element) => ({ element, className: element.className, hidden: element.hidden })),
      aboutIn: cardAboutButton.parentNode,
    };
  }

  // Puts the card set aside back on screen as it was left.
  function bringBack(saved) {
    lookingBack = null;
    left = null;
    ({ current, options, finishedAt, suggested, answerDetails, gradesAway } = saved.card);
    for (const { element, nodes, className, hidden } of saved.contents) {
      element.replaceChildren(...nodes);
      element.className = className;
      element.hidden = hidden;
    }
    for (const { element, className, hidden } of saved.shown) {
      element.className = className;
      element.hidden = hidden;
    }
    practiceAgainButton.textContent = saved.practiceAgainText;
    // "About this word" lies over the writing area's edge on a writing card;
    // on the others it was on the face, and came back with it.
    if (saved.aboutIn && saved.aboutIn !== cardAboutButton.parentNode) {
      saved.aboutIn.append(cardAboutButton);
    }
    flows.tone.resume();
    flows.recall.resume();
    stopwatch.resume();
  }

  function lookBackAt(index) {
    lookingBack = index;
    const entry = graded[index];
    // From the end of Review, which looks again every few seconds.
    clearTimeout(recheckTimer);
    donePanel.hidden = true;
    studyArea.hidden = false;
    setFocus(true);
    stopFlows();
    hideGrades();
    endLesson();
    showNotice('');
    // A card left (setAside) keeps its time, paused; from the end of Review
    // there is none.
    if (!left) {
      stopwatch.stop();
    }
    current = { word: entry.word, type: entry.type, card: entry.card, ...(entry.other && { script: entry.script, other: true }) };
    const back = graded.length - index;
    // Short: "Sentence · writing · the card before" took two lines on a phone.
    typeElement.textContent = t('review.labelBack', { label: labelFor(entry.word, entry.type), count: back });
    showScriptFlag(entry.word);
    // On the card's face, whatever its kind.
    showPartsFor('meaning');
    // Above a writing or tone card, whose face has a square for each
    // character; the other kinds have the reading and meaning on their face.
    if (entry.type === 'writing') {
      showMeaning(entry.word, entry.withSentence ? entry.word[entry.script] : null, entry.script);
    } else if (entry.type === 'tone') {
      meaningElement.classList.remove('with-sentence');
      meaningElement.textContent = entry.word.definition;
      labelMeaning(entry.word);
    } else {
      meaningElement.textContent = '';
    }
    if (entry.type === 'writing' || entry.type === 'tone') {
      showPinyin();
    } else {
      pinyinElement.hidden = true;
    }
    pinyinButton.hidden = true;
    offerListen(true);
    showPast();
    pastTaps.mark();
  }

  function showPast() {
    const entry = graded[lookingBack];
    showPastCard(
      cardFace,
      {
        type: entry.type,
        text: entry.word[entry.script],
        script: entry.script,
        reading: readingOf(entry.word),
        meaning: entry.word.definition,
        drawings: entry.drawings,
        passedPerChar: entry.review.passedPerChar,
        skippedPerChar: entry.review.skippedPerChar,
      },
      {
        onVerdict: changeVerdict,
        onBack: lookingBack > 0 ? () => lookBackAt(lookingBack - 1) : null,
        onForward: lookForward,
      },
    );
    // At the face's bottom left, as on a card just answered.
    showCardAbout();
    renderPastGrades();
  }

  // The grades under a card looked back at: what each would have done at
  // the time, the one given pressed.
  function renderPastGrades() {
    const entry = graded[lookingBack];
    const time = entry.review.time;
    const choices = gradeOptions(entry.cardBefore ? entry.cardBefore.fsrsState : null, new Date(time));
    const changeable = canCorrect(entry);
    const given = gradeFor(entry.review.grade, settings.gradeButtons);
    const buttons = gradeButtons(settings.gradeButtons);
    gradeRow.replaceChildren();
    gradeRow.classList.toggle('two', buttons.length === 2);
    for (const [index, { value, label }] of buttons.entries()) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = value === given ? 'grade primary' : 'grade';
      button.setAttribute('aria-pressed', String(value === given));
      button.title = t('review.gradeKey', { grade: label, key: index + 1 });
      button.setAttribute('aria-keyshortcuts', String(index + 1));
      button.disabled = !changeable;
      const wait = document.createElement('span');
      wait.className = 'wait';
      wait.textContent = formatInterval(choices[value].due - time);
      button.append(label, wait);
      button.addEventListener('click', () => regrade(value));
      gradeRow.appendChild(button);
    }
    gradeRow.hidden = false;
    showNotice(changeable ? '' : t('review.gradedSince'));
  }

  // A review can be corrected while it is still the card's latest, and the
  // word is still there.
  function canCorrect(entry) {
    const stored = data.cards().get(entry.card.id);
    return Boolean(stored) && stored.lastReviewedAt === entry.review.time && data.words().some((word) => word.id === entry.word.id);
  }

  // Saves the review again with grade `value` (and these verdicts on a
  // writing card), and the card as that grade would have left it.
  async function correct(entry, value, passedPerChar, extra = {}) {
    const { card, review } = await log.correct(entry, value, passedPerChar, extra);
    data.keep({ cards: [card] });
    entry.card = card;
    entry.review = review;
    // The times held have the new grade too (they are not read again).
    const held = reviewTimes.findIndex((time) => time.id === review.id);
    if (held !== -1) {
      reviewTimes[held] = reviewTime(review);
      misses = null; // a grade changed: when cards were last forgotten may too
      heldResults = null; // and which character was missed
      missedLeeches = null; // and whether it takes a place in today's budget
    }
  }

  // A grade tapped on a card looked back at: saved if it differs, and on.
  async function regrade(value) {
    const entry = graded[lookingBack];
    if (!entry || !canCorrect(entry)) {
      return;
    }
    if (value !== gradeFor(entry.review.grade, settings.gradeButtons)) {
      await correct(entry, gradeFor(value, settings.gradeButtons), entry.review.passedPerChar);
    }
    lookForward();
  }

  // A character's square tapped on a writing or tone card looked back at:
  // its verdict turns, and the grade becomes the one then suggested.
  async function changeVerdict(index) {
    const entry = graded[lookingBack];
    if (!entry || !canCorrect(entry)) {
      return;
    }
    const verdicts = [...entry.review.passedPerChar];
    verdicts[index] = !verdicts[index];
    const suggestion =
      entry.type === 'tone'
        ? toneSuggestion(verdicts)
        : suggestGrade({
            passedPerChar: verdicts,
            suggestedPerChar: entry.review.suggestedPerChar ?? [],
            hintPerChar: entry.review.hintPerChar ?? [],
          });
    // A tone's verdict given by the learner is not a variant accepted.
    const variants = entry.review.variantPerChar?.map((variant, each) => variant && each !== index);
    await correct(entry, gradeFor(suggestion, settings.gradeButtons), verdicts, variants ? { variantPerChar: variants } : {});
    showPast();
  }

  function lookForward() {
    if (lookingBack !== null && lookingBack < graded.length - 1) {
      lookBackAt(lookingBack + 1);
      return;
    }
    if (left) {
      bringBack(left);
      return;
    }
    lookingBack = null;
    showNotice('');
    showNext();
  }

  // A tap on the face of a card looked back at goes on (the arrows and the
  // squares keep their taps to themselves).
  cardFace.addEventListener('pointerup', () => {
    if (lookingBack !== null && pastTaps.isFresh()) {
      lookForward();
    }
  });

  // ---- Streaks (streak.js) ----

  // (The grade is kept for practice, which takes cards missed today first,
  // the duration for the Progress tab's time studied, and a writing
  // review's verdicts made in the app, which say which character was
  // missed, for a leech's cause: about 3,600 short lists in the owner's
  // 191,000 reviews, 2026-12-04.)
  const reviewTime = ({ id, cardId, wordId, type, time, markedKnown, grade, duration, passedPerChar }) => ({
    id,
    cardId,
    wordId,
    time,
    markedKnown,
    grade,
    duration,
    ...(type === 'writing' && Array.isArray(passedPerChar) ? { passedPerChar } : {}),
  });

  // Adds reviews just saved to those counted.
  function noteReviews(reviews) {
    const times = reviews.map(reviewTime);
    reviewTimes.push(...times);
    savedWhileReading?.push(...times);
  }

  // Reads the reviews' times from the database, in the background (see
  // reviewsRead). Until a new reading is done, the times read before stand.
  function readReviews() {
    const saved = [];
    savedWhileReading = saved;
    reviewsReading = (async () => {
      const times = [];
      // Grouped by study day as they are read, for the streak (readDays).
      const days = studyDays();
      const day = studyDayKey(Date.now());
      await getAllInParts('reviews', (part) => {
        const partTimes = part.map(reviewTime);
        times.push(...partTimes);
        days.add(partTimes);
      });
      if (savedWhileReading !== saved) {
        return; // a newer reading has begun
      }
      // There are only ever a few saved meanwhile, so looking for each is quick.
      const missed = saved.filter((time) => !times.some((read) => read.id === time.id));
      reviewTimes = [...times, ...missed];
      readDays = { day, reviews: reviewTimes, days };
      savedWhileReading = null;
      reviewsRead = true;
    })();
  }

  // Reads the reviews again only if some were saved that are not counted
  // here: by an import, combining backups or "I know this word" elsewhere.
  // Reviews are never deleted, so then there are more of them than are held.
  // The words are read again after every change on the Decks tab (studyData.js), and reading the
  // owner's 185,000 each time made adding a sentence take seconds on a
  // tablet, more with each one added (2026-11-06).
  //
  // One check at a time, each after the reading before it is done: on a
  // tablet the reading at startup can still be under way when a sentence is
  // added, and a reading begun beside it doubled the work.
  let reviewsChecked = Promise.resolve();
  function readReviewsIfChanged() {
    reviewsChecked = reviewsChecked.then(async () => {
      await reviewsReading;
      if (!reviewsRead || (await countAll('reviews')) !== reviewTimes.length) {
        readReviews();
        await reviewsReading;
      }
    });
  }

  // "What are tones?" on a tone card (toneFlow.js) until this many tone
  // cards have been graded: by then the learner shows they know what a tone
  // is (the owner, 2026-10-21). A lesson's tone step is practice and is not
  // saved, and a word answered by "I know this word" was not answered at all,
  // so neither counts.
  // Reviews are never deleted, so once enough are counted it stays so,
  // without looking through them all again for each tone card.
  const TONE_HELP_UNTIL = 3;
  let toneHelpOver = false;
  function offerToneHelp() {
    if (!reviewsRead) {
      return false; // only for a moment, as the app starts
    }
    if (!toneHelpOver) {
      // Counting stops at the number needed: going through every review
      // took a tenth of a second on a tablet with a long history.
      let toneReviews = 0;
      for (const review of reviewTimes) {
        if (/#tone(#|$)/.test(review.cardId) && !review.markedKnown && ++toneReviews >= TONE_HELP_UNTIL) {
          break;
        }
      }
      toneHelpOver = toneReviews >= TONE_HELP_UNTIL;
    }
    return !toneHelpOver;
  }
  const streakGoal = () => ({ cards: settings.streakCards, words: settings.streakWords });

  // What was studied before today, counted once a day: counting all the
  // reviews after every grade took a moment the card couldn't be used in,
  // with years of history (the owner's 186,000 from Skritter, 2026-10-24).
  // Only today's reviews and words are counted each time. Counted afresh
  // when the reviews are read again (after an import or combining
  // backups), the only way the days before today can change.
  let studyBefore = null; // { day, reviews, days }

  function streakNow(now) {
    const day = studyDayKey(now);
    const dayStart = startOfStudyDay(now);
    if (studyBefore?.day !== day || studyBefore.reviews !== reviewTimes) {
      const wordsBefore = data.words().filter((word) => word.learnedAt < dayStart);
      let days;
      if (readDays?.day === day && readDays.reviews === reviewTimes) {
        // Every review before today was there when they were read today.
        days = new Map([...readDays.days.byDay(wordsBefore)].filter(([key]) => key < day));
      } else {
        days = studyByDay(
          reviewTimes.filter((review) => review.time < dayStart),
          wordsBefore,
        );
      }
      studyBefore = { day, reviews: reviewTimes, days };
    }
    const today = studyByDay(
      reviewTimes.filter((review) => review.time >= dayStart),
      data.words().filter((word) => word.learnedAt >= dayStart),
    );
    return streakAt(new Map([...studyBefore.days, ...today]), now, streakGoal());
  }

  // After a grade or a word learned, the moment today may start to count
  // (streakScreen.js says when what is shown): the streak screen at once the
  // first time ever, or when this was the end of Review or of today's words
  // in Learn; otherwise the small pill, so studying goes on undisturbed.
  // showNext() has just set `atEnd`: it does so before it first waits.
  function noteStreak() {
    if (!settings.streaks) {
      return;
    }
    if (!reviewsRead) {
      reviewsReading.then(noteStreak);
      return;
    }
    const now = Date.now();
    const shown = atEnd || streakScreen.isFirst() ? showStreakIfWaiting() : false;
    if (!shown) {
      streakScreen.showPill(streakNow(now), studyDayKey(now), streakGoal());
    }
  }

  // The streak screen, if today counts and it hasn't been shown today: at
  // a pause in studying. then: what to do once it is closed. True if shown.
  function showStreakIfWaiting(then = null) {
    // Not yet while the app is starting: it waits for the next pause.
    if (!settings.streaks || !reviewsRead) {
      return false;
    }
    const now = Date.now();
    return streakScreen.showIfNew(streakNow(now), studyDayKey(now), streakGoal(), then);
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
    const knownLink = practicing && round?.which === 'chars' ? knownWeakCharLink() : null;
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
    // but wait until tracing ends (endTracing shows them).
    if (flows.writing.isTracing()) {
      return;
    }
    gradeRow.hidden = false;
    // Not on a weak character practiced: its word may be one made for it
    // from the dictionary, not the learner's (practiceCharacters).
    editWordButton.hidden = round?.which === 'chars';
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
    if (practicing && !round) {
      return;
    }
    if (!practicing) {
      finishedAt = new Date();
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
    lookUpPastMisses(current, Array.from(asked.text).filter((char) => char.trim() !== '').length);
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
      hideStrokeCount: !settings.strokeCountInReview && lesson === null,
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
        traceIfLeech(result);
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

  // A leech's writing card: the characters missed in its earlier reviews
  // (pastMissedChars in leeches.js), read as the card comes up, as for a
  // tone card below; null until then, or if the reviews don't say.
  let pastMissed = null;
  function lookUpPastMisses(shown, length) {
    pastMissed = null;
    const { word, card } = shown;
    if (practicing || lesson !== null || !card || lapsesOf(card) < settings.leechLapses) {
      return;
    }
    getReviewsOfWord(word.id).then((reviews) => {
      if (current === shown) {
        pastMissed = pastMissedChars(card, reviews, length);
      }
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
      offerHelp: offerToneHelp(),
      // On a leech: "You said jià last time too."
      repeatsLastMiss: (position, tone) => toneRepeats(position, tone),
      onDone(result) {
        offerGrades(toneSuggestion(result.passedPerChar), details(result));
      },
      // A box tapped once answered: the suggestion follows (as for writing).
      onVerdictChange(result) {
        if (options) {
          suggested = toneSuggestion(result.passedPerChar);
          answerDetails = details(result);
          renderGrades();
        }
      },
      onContinue: () => grade(suggested),
      backToCard: backToCard(),
    });
  }

  // One wrong tone fails the card.
  function toneSuggestion(passedPerChar) {
    return passedPerChar.every(Boolean) ? GOOD : AGAIN;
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
      const tip = changes.length > 0 ? answerTip(word, changes, formsContextOf(word), openAbout) : null;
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
    lookingBack = null;
    left = null;
    stopFlows();
    hideGrades();
    if (type === 'tone' && toneAnswersOf(word) === null) {
      return false;
    }
    practicing = true;
    current = { word, type, card: null };
    offerListen(false);
    endLesson();
    showScriptFlag(word);
    showPartsFor(type);
    if (type === 'tone') {
      showToneCard();
    } else {
      showRecallCard(type);
    }
    return true;
  }

  // ---- The lesson for a new word ----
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

  // The lesson in progress: { steps, index }, or null.
  let lesson = null;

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

  function endLesson() {
    lesson = null;
    lessonNote.hidden = true;
    skipLessonButton.hidden = true;
    lessonAboutWanted = false;
    cardAboutButton.hidden = true;
    lessonNextButton.hidden = true;
  }

  // The steps for the word on screen (`current` set first), written in the
  // script of the card up (lessonStepsFor in cardCatalog.js).
  function stepsFor(word, newWord) {
    return catalog.lessonStepsFor(word, { newWord, script: cardScript(word) });
  }

  // The word on screen turned out to have no stroke data in the script it
  // was to be written in: it can't have a writing card there (cardCatalog.js).
  function noStrokeData(word) {
    catalog.markUnwritable(word, cardScript(word));
  }

  // Shows the lesson's current step. Returns false if the word turns out to
  // have no stroke data, so that it cannot be written at all.
  async function showLessonStep() {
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
    // In Learn, today's words take its place (showStrip).
    showStrip();
    if (step !== 'meet') {
      hideLearnedPill();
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
    // well away from "I know this word" (placeLessonAbout; the owner,
    // 2026-11-23). Not in Review's lessons, whose last step is graded.
    // (Nor in a lesson repeated, opened from the page.)
    lessonAboutWanted = current.learning && !current.repeating;
    // After this step's parts are shown or hidden, further down.
    queueMicrotask(placeLessonAbout);
    // A tip beside it, the first time (tips.js).
    document.dispatchEvent(new CustomEvent('screen-shown', { detail: 'lesson' }));
    lessonNextButton.hidden = true;
    // A sentence read at its lesson's last step goes on as a word written
    // from memory does: "Next word", or "Done" at the end of today's words.
    const lastRead = step === 'read' && lesson.index === lesson.steps.length - 1 && current.learning;
    lessonNextButton.textContent = t(
      !lastRead ? 'study.lessonNextButton' : isLastOfBatch() ? 'review.done' : 'review.nextWord',
    );
    stopFlows();
    hideGrades();
    // A word being learned can be heard at every step.
    offerListen(true);

    const script = cardScript(word);
    // What a writing step writes: the word; for a sentence, its word to fill
    // in, with the sentence and its gap shown under its meaning, as on its
    // writing card in Review (showWritingCard).
    const asked = sentence ? sentenceWriting(word, script, 'word') : { text: word[script], prompt: null };
    // Above the card: the word's meaning, or the sentence's with its gap.
    const showLessonMeaning = () => {
      if (sentence) {
        showMeaning(word, asked.prompt, script);
      } else {
        meaningElement.classList.remove('with-sentence');
        meaningElement.textContent = word.definition;
        labelMeaning(word);
      }
    };
    if (step === 'test') {
      pinyinElement.hidden = true;
      showPartsFor('writing');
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
        continueLabel: t(isLastOfBatch() ? 'review.done' : 'review.nextWord'),
        judgeChar: (facts) => judgeChar({ ...facts, hintCountsAs: settings.hintCountsAs }),
        onCharStart: () => putToolsAway(false),
        onWordDone() {
          showPinyin();
          // The gap is filled in: the whole sentence is shown.
          if (asked.prompt) {
            showMeaning(word, word[script], script);
          }
          const chip = learnStrip.querySelector('.current');
          chip?.classList.remove('asking');
          chip?.removeAttribute('aria-label');
          putToolsAway(true);
          speakAfterStep();
        },
        onContinue: () => nextLessonStep(),
      });
    }

    if (step === 'meet') {
      // The word, its reading and its meaning, on the card's face. Above it
      // the meaning and the reading are there too, but invisible ("ghost"),
      // so that they take the same room as in the next steps and the card
      // sits exactly where the writing area will (the owner, 2026-10-31:
      // the card jumped down at step 2, by 75px on a 390×844 phone).
      pinyinButton.hidden = true;
      showPartsFor('meaning');
      showLessonMeaning();
      showPinyin();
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
      const described = describeReading(readingOf(word));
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
      addPartOfSpeech(word, stillMeeting);
      addMeasureLine(word, script, stillMeeting);
      addTip(word, script, stillMeeting);
      lessonNextButton.hidden = false;
      // The word is spoken by itself only once something has been tapped
      // here: not on arriving at the tab, when a voice out of nowhere would
      // startle (and a browser may not allow sound yet anyway).
      if (settings.sound === 'auto' && tappedSinceArriving) {
        speakCurrent();
      }
      return true;
    }

    if (step === 'read') {
      // A sentence alone on its card, to read, as its meaning card in
      // Review; a tap shows its reading and meaning, the next goes on.
      // Practice: nothing is saved. Nothing above the card gives it away.
      pinyinButton.hidden = true;
      showPartsFor('meaning');
      meaningElement.textContent = '';
      pinyinElement.hidden = true;
      flows.recall.start({
        word,
        script,
        reading: readingOf(word),
        ask: 'meaning',
        onReveal() {
          lessonNextButton.hidden = false;
          speakAfterStep();
        },
        onContinue: () => nextLessonStep(),
      });
      return true;
    }

    // While it is being learned, the word's meaning and reading are in view.
    pinyinButton.hidden = true;
    showPinyin();
    if (step === 'tone') {
      showLessonMeaning();
      showPartsFor('tone');
      flows.tone.start({
        word,
        script,
        reading: readingOf(word),
        answers: toneAnswersOf(word),
        offerHelp: offerToneHelp(),
        // Practice: nothing is saved, and the tone card comes by itself later.
        // Once answered, "Next step" takes the tone buttons' place, as the
        // grades do in Review: one row under the card (the owner, 2026-10-27).
        onDone() {
          toneButtonRow.hidden = true;
          lessonNextButton.hidden = false;
          speakAfterStep();
        },
        onContinue: () => nextLessonStep(),
      });
      return true;
    }
    showPartsFor('writing');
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
      onContinue: () => nextLessonStep(),
    });
  }

  async function nextLessonStep(toIndex = lesson.index + 1) {
    const shown = current;
    if (toIndex >= lesson.steps.length && current.repeating) {
      endLesson();
      stopFlows();
      showRepeatDone();
      return;
    }
    // Each step of a lesson counts up to the limit of its own (timing.js).
    stopwatch.lap();
    if (toIndex >= lesson.steps.length) {
      // A lesson without writing (writing cards are off, or the word has no
      // stroke data) ends here; with writing it ends when the test is graded.
      await finishLearning();
      return;
    }
    lesson.index = toIndex;
    if ((await showLessonStep()) === false && current === shown) {
      noStrokeData(current.word);
      showNext();
    }
  }

  lessonNextButton.addEventListener('click', () => {
    if (formsLesson) {
      nextFormStep();
    } else if (lesson) {
      nextLessonStep();
    }
  });
  // At a new word's first look, a tap on the card does the same as "Next
  // step". (On the other steps the card's face belongs to the tone card or
  // is out of sight; those flows listen for their own taps.)
  cardFace.addEventListener('click', () => {
    // So it does at every step of learning forms (the last: shows the answer).
    if (formsLesson) {
      nextFormStep();
      return;
    }
    if (lesson && lesson.steps[lesson.index] === 'meet' && !lessonNextButton.hidden) {
      nextLessonStep();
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
    if (formsLesson) {
      finishForm(true);
      return;
    }
    // (Not offered in a lesson repeated, which saves nothing.)
    if (!lesson || !current || current.repeating) {
      return;
    }
    const { word, learning } = current;
    const { steps, index } = lesson;
    // Skipping isn't studying: the time so far is not kept.
    stopwatch.stop();
    let known = log.known(word, data.cardList());
    if (learning) {
      // In Learn it can be taken back for a moment ("Undo" on the pill,
      // below): it is saved only once the pill goes away (commitKnown).
      // One skipped before is final now.
      commitKnown();
    } else {
      known = await log.saveKnown(known);
      noteReviews(known.reviews);
    }
    // In Learn, held before it is saved: Undo takes it back (undoKnown).
    data.keep({ words: [known.word], cards: known.cards });
    stopFlows();
    endLesson();
    if (learning) {
      justLearned = null;
      showNextToLearn();
      // Only now: bringing the next word up hides the pill there was, and
      // the pill going away is what saves (hideLearnedPill).
      pendingKnown = { known, word, steps, index };
      showUndoPill(word);
    } else {
      showNext();
    }
  });

  // ---- Learning new words (the Learn tab) ----
  //
  // A word added to the app waits until it is learned here; only then do its
  // cards come up in Review. Learn takes the waiting words one at a time, in
  // the order of the queue, and teaches each with the lesson above. The
  // "new words per day" setting is a goal, shown as progress; one can go on
  // past it.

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

  // The sitting: how many words it has (`size`) and the IDs of those
  // learned so far, in order. Made when Learn opens (firstBatch), again at
  // "Learn 5 more"; null until then.
  let batch = null;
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
  function firstBatch(learnedToday, waiting, goal) {
    const dayStart = startOfStudyDay(Date.now());
    const today = studyWords()
      .filter((word) => !learnedWhenAdded(word) && word.learnedAt >= dayStart)
      .sort((a, b) => a.learnedAt - b.learnedAt);
    const left = Math.min(Math.max(0, goal - learnedToday), waiting);
    return { size: today.length + left, ids: today.map((word) => word.id), first: true };
  }

  // How many words "Learn 5 more" offers.
  function moreToLearn(waiting) {
    return Math.min(goalForToday() || LEARN_MORE_WITHOUT_GOAL, waiting);
  }

  // True if the word on screen is the last of the sitting: its lesson ends
  // with "Done" rather than "Next word".
  function isLastOfBatch() {
    if (!batch || !current?.learning) {
      return true;
    }
    return batch.ids.length + 1 >= batch.size || learnCounts().waiting <= 1;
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
    const shown = Boolean(batch && lesson && current?.learning && mode === 'learn');
    learnStrip.hidden = !shown;
    typeElement.classList.toggle('for-screen-readers', shown);
    if (!shown) {
      return;
    }
    const box = (kind, word) => {
      const element = document.createElement(word ? 'button' : 'span');
      element.className = `learn-chip ${kind}`;
      if (word) {
        element.type = 'button';
        element.title = t('review.aboutThisWord');
        element.addEventListener('click', () => (kind === 'current' ? openAbout() : showWord(word)));
        const script = scriptFor(word, settings);
        const text = document.createElement('span');
        text.className = 'chip-word';
        text.lang = langFor(script);
        // A sentence by its first characters (shortForm).
        text.textContent = shortForm(word, script);
        element.append(text);
      }
      return element;
    };
    const now = box('current', current.word);
    const asking = lesson.steps[lesson.index] === 'test';
    now.classList.toggle('asking', asking);
    // Its characters hidden, it is named for screen readers by what it does.
    if (asking) {
      now.setAttribute('aria-label', t('review.aboutThisWord'));
    }
    const bar = document.createElement('span');
    bar.className = 'chip-steps';
    for (let index = 0; index < lesson.steps.length; index++) {
      const part = document.createElement('span');
      part.classList.toggle('done', index <= lesson.index);
      bar.append(part);
    }
    now.append(bar);
    const size = Math.max(batch.size, batch.ids.length + 1);
    const count = document.createElement('span');
    count.className = 'chip-count';
    count.textContent = `${batch.ids.length + 1}/${size}`;
    learnStrip.replaceChildren(
      count,
      ...batchWords().map((word) => box('learned', word)),
      now,
      ...Array.from({ length: size - batch.ids.length - 1 }, () => box('to-come')),
    );
    learnStrip.setAttribute('aria-label', t('review.todaysWords', { learned: batch.ids.length, size }));
    // (A pixel allowed for rounding.)
    for (const look of ['words', 'squares', 'count']) {
      learnStrip.dataset.look = look;
      if (learnStrip.scrollWidth <= learnStrip.clientWidth + 1) {
        break;
      }
    }
    // As small squares, the learned words are too small to tap: plain boxes.
    if (learnStrip.dataset.look !== 'words') {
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
  // there (showLessonStep), so nothing moves; gone after a few seconds or
  // at the next step.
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
      noteReviews(saved.reviews);
      // The word held is the one saved, unless it has changed since.
      if (data.words().some((entry) => entry === pending.known.word)) {
        keepWord(saved.word);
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
    if (!pending || !active || mode !== 'learn') {
      return;
    }
    pendingKnown = null;
    clearTimeout(pillTimer);
    learnedPill.hidden = true;
    const { known, word } = pending;
    data.keep({ words: [word], goneCardIds: known.cards.map((card) => card.id) });
    // The next word is put away unlearned; its time is not kept.
    stopwatch.stop();
    stopFlows();
    endLesson();
    const { learnedToday, waiting } = learnCounts();
    countsElement.textContent = t('review.learnCounts', { learned: learnedToday, goal: goalForToday(), waiting });
    atEnd = false;
    // As startNextWord, at the step it was at.
    current = { word, type: 'writing', card: null, learning: true };
    stopwatch.start();
    setFocus(true);
    page.classList.remove('learn-summary');
    lesson = { steps: pending.steps, index: pending.index };
    donePanel.hidden = true;
    studyArea.hidden = false;
    showScriptFlag(word);
    const shown = current;
    if ((await showLessonStep()) === false && current === shown) {
      noStrokeData(word);
      startNextWord();
    }
  }

  // The end of today's words: the goal reached, or no word left to learn.
  // The words of the sitting (a tap opens a word's page), the streak, and
  // "Review them now" (the main button: their cards are in Review now; the
  // owner, 2026-10-31) and "Learn 5 more". No "Done for today": the way
  // back is in the top bar (the owner).
  function showSummary(learnedToday, waiting, goal) {
    showLearnMessage('', false, waiting === 0);
    // The card's empty rows above are put away (style.css), or the summary
    // starts a third of the way down.
    page.classList.add('learn-summary');
    const goalReached = goal > 0 && learnedToday >= goal;
    const heading = document.createElement('h2');
    heading.className = 'done-heading';
    heading.textContent = t(goalReached ? 'review.summaryGoal' : 'review.summaryAllLearned');
    const parts = [heading];
    const line = (text, className) => {
      const element = document.createElement('p');
      element.textContent = text;
      if (className) {
        element.className = className;
      }
      return element;
    };
    if (goalReached && waiting === 0) {
      parts.push(line(t('review.noMoreWaiting')));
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
      fillReading(reading, describeReading(readingOf(word)).main);
      const meaning = document.createElement('span');
      meaning.className = 'learned-meaning';
      fillWithoutChinese(meaning, word);
      button.append(characters, ...(sentence ? [] : [reading]), meaning);
      button.addEventListener('click', () => showWord(word));
      const item = document.createElement('li');
      item.append(button);
      list.append(item);
    }
    parts.push(list);
    const streak = settings.streaks ? streakLine(streakNow(Date.now()), streakGoal()) : '';
    if (streak) {
      parts.push(line(streak, 'done-streak'));
    }
    parts.push(line(t('review.summaryCards'), 'done-next'));
    doneMessage.replaceChildren(...parts);
    reviewNowButton.hidden = false;
    const more = moreToLearn(waiting);
    learnNextButton.textContent = t('review.learnMore', { count: more });
    learnNextButton.classList.remove('primary');
    learnNextButton.hidden = waiting === 0;
    // "Add words" when none is left, beside the main button.
    addWordsButton.classList.remove('primary');
    // The moment for the message about long-term storage (storageMessage.js).
    document.dispatchEvent(new CustomEvent('screen-shown', { detail: 'learned' }));
  }

  // The word on screen has been through its lesson: mark it as learned.
  async function finishLearning() {
    // How long the lesson took, in milliseconds (timing.js).
    const learnDuration = stopwatch.stop();
    const learned = await log.learned(current.word, learnDuration);
    keepWord(learned);
    justLearned = learned;
    batch?.ids.push(learned.id);
    showNext();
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
    const all = studyWords();
    const held = heldForGapWord(all, data.cards());
    return all.filter((word) => !learnedWhenAdded(word) && !held.has(word.id));
  }

  function learnCounts() {
    const plan = planSession(learnWords(), data.cards(), Date.now(), {
      newWordsPerDay: goalForToday(),
      // Every kind: hasCardType says which are switched on, since
      // sentences have settings of their own.
      enabledTypes: CARD_TYPES,
      catalog: { hasCardType, scriptOf: catalog.scriptOf },
    });
    return { learnedToday: plan.learnedToday, waiting: plan.waitingCount };
  }

  // "Add words", which opens Decks, or nothing (on: false). With no words at
  // all, a ready-made level to start with comes first, as the main button,
  // with "Add my own words" and "Choose another level" (roadmap item 2; the
  // owner, 2026-10-19: someone who skipped the introduction is led from
  // here rather than left on an empty screen). main.js handles the taps.
  function offerAdding(on) {
    const start = on && data.words().length === 0 ? startingLevel(settings) : null;
    addWordsButton.hidden = !on;
    addWordsButton.textContent = t(start ? 'review.addMyOwnWords' : 'review.addWordsButton');
    // One main button on a screen.
    addWordsButton.classList.toggle('primary', !start);
    startLevelButton.hidden = !start;
    otherLevelButton.hidden = !start;
    if (start) {
      startLevelButton.textContent = t('review.startWith', { name: start.name });
    }
  }

  // Shows a message where the card would be, and optionally the button that
  // goes on to the next word.
  // canAdd: also offer "Add words", which opens Decks (offerAdding)
  function showLearnMessage(message, canGoOn, canAdd = false) {
    current = null;
    setFocus(false);
    offerListen(false);
    hideLearnedPill();
    page.classList.remove('learn-summary');
    studyArea.hidden = true;
    typeElement.textContent = '';
    showStrip();
    doneMessage.textContent = message;
    learnNextButton.classList.add('primary');
    learnNextButton.hidden = !canGoOn;
    reviewNowButton.hidden = true;
    offerAdding(canAdd);
    lessonBackButton.hidden = true;
    donePanel.hidden = false;
  }

  async function startNextWord() {
    const learned = justLearned;
    justLearned = null;
    const word = nextToLearn(learnWords(), data.cards());
    if (!word) {
      showNextToLearn();
      return;
    }
    showLearnedPill(learned);
    current = { word, type: 'writing', card: null, learning: true };
    stopwatch.start();
    setFocus(true);
    // After "Learn 5 more", the summary's class would keep the rows above
    // the card put away: no strip of today's words, and the card too high.
    page.classList.remove('learn-summary');
    lesson = { steps: stepsFor(word, true), index: 0 };
    donePanel.hidden = true;
    studyArea.hidden = false;
    showScriptFlag(word);
    const shown = current;
    if ((await showLessonStep()) === false && current === shown) {
      // No stroke data after all: the lesson starts again without writing.
      noStrokeData(word);
      startNextWord();
    }
  }

  // In Review the same button opens Learn (main.js does that).
  // In Learn, "Learn 5 more" at the end of today's words starts another
  // sitting of that many.
  learnNextButton.addEventListener('click', () => {
    if (mode === 'learn' && learningForms) {
      formsBatch = { size: Math.min(FORMS_PER_SITTING, formsWaiting().length), items: [] };
      showNextForm();
    } else if (mode === 'learn') {
      batch = { size: moreToLearn(learnCounts().waiting), ids: [] };
      startNextWord();
    } else if (mode === 'lesson') {
      startRepeat();
    }
  });

  // ---- Repeating a word's lesson ----
  //
  // "Repeat lesson" on the page of a word already learned (tester 2's R6,
  // 2026-10-17: a learner wanting more guided rounds before feeling at ease;
  // the owner, 2026-10-18): the lesson of the Learn tab for that word alone,
  // as practice. Nothing is saved: no review, no learnedAt, the schedule as
  // it was, and no "I know this word", which would grade the word's cards.
  // At the end, "Repeat lesson" again; the way back to the word's page is in
  // the top bar and beside it (main.js).

  // The word whose lesson is repeated, in the mode 'lesson'.
  let repeatedWord = null;

  async function startRepeat() {
    const word = data.words().find((entry) => entry.id === repeatedWord.id) || repeatedWord;
    current = { word, type: 'writing', card: null, learning: true, repeating: true };
    setFocus(true);
    lesson = { steps: stepsFor(word, true), index: 0 };
    donePanel.hidden = true;
    lessonBackButton.hidden = true;
    studyArea.hidden = false;
    showScriptFlag(word);
    const shown = current;
    if ((await showLessonStep()) === false && current === shown) {
      // No stroke data after all: the lesson starts again without writing.
      noStrokeData(word);
      startRepeat();
    }
  }

  function showRepeatDone() {
    showLearnMessage(t('review.lessonDone'), true);
    learnNextButton.textContent = t('review.repeatLesson');
    lessonBackButton.hidden = false;
  }

  // What the Learn tab shows: the next word's lesson or, at the end of
  // today's words and when there is nothing to learn, the summary or a
  // message.
  function showNextToLearn() {
    if (learningForms) {
      showNextForm();
      return;
    }
    const { learnedToday, waiting } = learnCounts();
    const goal = goalForToday();
    countsElement.textContent = t('review.learnCounts', { learned: learnedToday, goal, waiting });
    if (!batch) {
      batch = firstBatch(learnedToday, waiting, goal);
    }
    const finished = batch.ids.length > 0 && (batch.ids.length >= batch.size || waiting === 0);
    // The end of today's words: a moment for the streak screen.
    atEnd = finished || waiting === 0 || batch.size === 0;
    if (finished) {
      showSummary(learnedToday, waiting, goal);
    } else if (waiting === 0) {
      showLearnMessage(
        data.words().length === 0
          ? t('review.noWordsYet')
          : studyDeck()
            ? t('review.noneWaitingInDeck')
            : t('review.noneWaiting'),
        false,
        data.words().length === 0 || !studyDeck(),
      );
    } else if (batch.size === 0) {
      // Nothing for today, with no word learned here today to list: a goal
      // of 0, or one met by writing cards learned again in the other script.
      showLearnMessage(t('review.goalReached', { learned: learnedToday, goal }), true);
      learnNextButton.textContent = t('review.learnMore', { count: moreToLearn(waiting) });
    } else {
      startNextWord();
    }
  }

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
  // In Review, the cards in the other script come first in the same way
  // (otherCardsEntry), and the decks are ticked, as many as wanted: the
  // chooser is handed a list.
  function showDeckChoice() {
    const entry = formsEntry() ?? otherCardsEntry();
    otherOffered = entry?.id === OTHER_CARDS_CHOICE;
    const chosen =
      mode === 'review'
        ? settings.reviewDecks.filter((id) =>
            id === OTHER_CARDS_CHOICE ? otherOffered : data.decks().some((deck) => deck.id === id),
          )
        : learningForms && entry
          ? FORMS_CHOICE
          : studyDeck()
            ? settings.studyDeck
            : '';
    deckChooser.show(data.decks(), chosen, settings.script, entry);
    deckButton.hidden = data.decks().length < 2 && !entry;
    deckTag.hidden = data.decks().length < 2 && !entry;
    // (Empty otherwise, or it would be read as part of the deck's name.)
    const han = deckTag.querySelector('.deck-tag-han');
    const onForms = chosen === FORMS_CHOICE;
    han.textContent = !onForms ? '' : otherScriptName() === 'simplified' ? '简' : '繁';
    han.lang = langFor(otherScriptName());
    deckTag.classList.toggle('forms', onForms);
  }

  // Saving the setting has the next card worked out afresh (see refresh).
  // Today's words are the deck's: another deck starts afresh. So does Review,
  // as on opening it: it asks again how many cards to review, and practice
  // of the deck before ends (the owner, 2026-11-08: a card of the deck
  // came straight up instead).
  const deckChooser = createDeckChooser({
    buttons: [deckButton, deckTag],
    choose: (deckId) => {
      batch = null;
      formsBatch = null;
      // Review: the list ticked, saved.
      if (Array.isArray(deckId)) {
        sitting = null;
        round = null;
        settings.change('reviewDecks', deckId);
        return;
      }
      // The forms are no deck: chosen, Learn shows them; the deck studied
      // stays as it was.
      if (deckId === FORMS_CHOICE) {
        learningForms = true;
        endLesson();
        showDeckChoice();
        showNext();
        return;
      }
      if (learningForms) {
        learningForms = false;
        endFormsLesson();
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
  function dueNotes() {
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

  // The entry's ID in the deck chooser (no deck has it: deck IDs are random).
  const FORMS_CHOICE = '#forms';
  // The same for the cards in the other script in Review, and whether the
  // chooser offers them (see "Reviewing the cards in the other script").
  const OTHER_CARDS_CHOICE = '#other-cards';
  let otherOffered = false;
  const FORMS_PER_SITTING = 5;
  // True while Learn shows the forms (chosen in the deck chooser, or from
  // Review's end), until a deck is chosen or Learn is left.
  let learningForms = false;
  // True once ensureForms has shown what was waiting for them: the word's
  // page may load them first, with the setting off (forPage in
  // otherScriptForms.js).
  let formsShown = false;
  // The word on screen: { item, steps, index, shown } (shown: its reading,
  // at the last step).
  let formsLesson = null;
  // The sitting: { size, items } (items: those learned, in order).
  let formsBatch = null;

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
        if (active && current === null && lookingBack === null) {
          showNext();
        }
      }
      return forms;
    });
  }

  // The words with forms still to learn (waiting in otherScriptForms.js).
  function formsWaiting() {
    return forms.waiting();
  }

  // What the steps need to draw a word's card (formsContext in formsFlow.js);
  // a meaning's Chinese in the script the word is shown in on the card.
  function formsContextOf(word) {
    return formsContext(word, forms, { readingOf, scriptOf: cardScript, open: (of) => showWord(of), tappable: tappableText });
  }

  // What Learn shows on the forms: the next word's steps, or the end of the
  // sitting, or that there is nothing left.
  async function showNextForm() {
    if (!forms.loaded()) {
      showLearnMessage(t('learnForms.loading'), false);
      await ensureForms();
      if (!active || mode !== 'learn' || !learningForms) {
        return;
      }
    }
    const waiting = formsWaiting();
    countsElement.textContent = t('learnForms.counts', { count: waiting.length });
    if (!formsBatch) {
      formsBatch = { size: Math.min(FORMS_PER_SITTING, waiting.length), items: [] };
    }
    const finished = formsBatch.items.length > 0 && (formsBatch.items.length >= formsBatch.size || waiting.length === 0);
    atEnd = finished || waiting.length === 0;
    if (finished) {
      showFormsSummary(waiting.length);
    } else if (waiting.length === 0) {
      showLearnMessage(t('learnForms.noneLeft'), false);
    } else {
      startForm(waiting[0]);
    }
  }

  function startForm(item) {
    current = { word: item.word, type: 'meaning', card: null, learning: true, forms: true };
    // "Where else it changes" only when there is somewhere else.
    const somewhereElse = item.keys.some((change) => {
      const found = forms.elsewhere(change, item.word);
      return found.words.length > 0 || found.characters.length > 0;
    });
    const steps = FORMS_STEPS.filter((step) => step !== 'elsewhere' || somewhereElse);
    formsLesson = { item, steps, index: 0, shown: false };
    stopwatch.start();
    setFocus(true);
    // As in startNextWord, after "Learn 5 more forms".
    page.classList.remove('learn-summary');
    donePanel.hidden = true;
    studyArea.hidden = false;
    showScriptFlag(null);
    showFormStep();
  }

  // The notes above the card, a step at a time.
  const FORM_NOTES = {
    changed: 'learnForms.noteChanged',
    elsewhere: 'learnForms.noteElsewhere',
    read: 'learnForms.noteRead',
  };

  function showFormStep() {
    const { item, steps, index, shown } = formsLesson;
    const step = steps[index];
    const { word } = item;
    const context = formsContextOf(word);
    typeElement.textContent = t('learnForms.step', { step: index + 1, steps: steps.length });
    lessonNote.textContent = t(FORM_NOTES[step], { inScript: t(context.view.other === 'simplified' ? 'learnForms.inSimplified' : 'learnForms.inTraditional') });
    lessonNote.hidden = false;
    skipLessonButton.textContent = t('learnForms.canRead');
    skipLessonButton.hidden = false;
    stopFlows();
    hideGrades();
    offerListen(true);
    showPartsFor('meaning');
    // As at a new word's first look (showLessonStep): the meaning and reading
    // above take their room, invisible, so that the card doesn't move.
    pinyinButton.hidden = true;
    labeledWord = null;
    meaningElement.textContent = word.definition;
    showPinyin();
    meaningElement.classList.add('ghost');
    pinyinElement.classList.add('ghost');
    const parts =
      step === 'changed'
        ? changedFace(item, context)
        : step === 'elsewhere'
          ? elsewhereFace(item, context)
          : readFace(word, shown, context);
    cardFace.classList.toggle('with-tip', step === 'changed');
    cardFace.classList.toggle('forms-list', step === 'elsewhere');
    cardFace.replaceChildren(...parts);
    showFormsStrip();
    lessonNextButton.hidden = false;
    const last = !formsBatch || formsBatch.items.length + 1 >= formsBatch.size;
    lessonNextButton.textContent =
      step !== 'read'
        ? t('study.lessonNextButton')
        : !shown
          ? t('learnForms.show')
          : t(last ? 'review.done' : 'learnForms.nextForm');
  }

  async function nextFormStep() {
    const step = formsLesson.steps[formsLesson.index];
    if (step === 'read' && !formsLesson.shown) {
      formsLesson.shown = true;
      showFormStep();
      if (settings.sound === 'auto') {
        speakCurrent();
      }
      return;
    }
    if (formsLesson.index + 1 < formsLesson.steps.length) {
      formsLesson.index += 1;
      showFormStep();
      return;
    }
    await finishForm(false);
  }

  // The word's forms are learned: `formsLearnedAt`, and its cards in the
  // other script start in Review. known: "I can read this", those cards
  // answered Easy (markedKnown).
  async function finishForm(known) {
    const { item } = formsLesson;
    const word = data.words().find((entry) => entry.id === item.word.id) ?? item.word;
    stopwatch.stop();
    const { word: saved, cards: newCards, reviews } = await log.formsLearned(word, data.cardList(), known);
    data.keep({ words: [saved], cards: newCards });
    noteReviews(reviews);
    formsBatch?.items.push({ ...item, word: saved });
    endFormsLesson();
    showNextForm();
  }

  // Leaves the steps: the buttons they relabeled get their own text back.
  function endFormsLesson() {
    formsLesson = null;
    lessonNextButton.textContent = t('study.lessonNextButton');
    skipLessonButton.textContent = t('review.skipLessonButton');
    cardFace.classList.remove('forms-list');
  }

  // The top line: the sitting's words as small boxes, each with the new form
  // it teaches (争), as today's words in Learn (showStrip).
  function showFormsStrip() {
    learnStrip.hidden = false;
    typeElement.classList.add('for-screen-readers');
    const shownOf = (item) => {
      const view = forms.viewOf(item.word);
      return item.keys.length > 0
        ? changeShown(item.keys[0], item.word, forms.table(), view).after
        : item.word[view.other];
    };
    const box = (kind, item) => {
      const chip = document.createElement('span');
      chip.className = `learn-chip ${kind}`;
      if (item) {
        const text = document.createElement('span');
        text.className = 'chip-word';
        text.lang = langFor(forms.viewOf(item.word).other);
        text.textContent = shownOf(item);
        chip.append(text);
      }
      return chip;
    };
    const now = box('current', formsLesson.item);
    const bar = document.createElement('span');
    bar.className = 'chip-steps';
    formsLesson.steps.forEach((step, index) => {
      const part = document.createElement('span');
      part.classList.toggle('done', index <= formsLesson.index);
      bar.append(part);
    });
    now.append(bar);
    const size = Math.max(formsBatch.size, formsBatch.items.length + 1);
    const count = document.createElement('span');
    count.className = 'chip-count';
    count.textContent = `${formsBatch.items.length + 1}/${size}`;
    learnStrip.replaceChildren(
      count,
      ...formsBatch.items.map((item) => box('learned', item)),
      now,
      ...Array.from({ length: size - formsBatch.items.length - 1 }, () => box('to-come')),
    );
    learnStrip.setAttribute('aria-label', t('learnForms.todaysForms', { learned: formsBatch.items.length, size }));
    for (const look of ['words', 'squares', 'count']) {
      learnStrip.dataset.look = look;
      if (learnStrip.scrollWidth <= learnStrip.clientWidth + 1) {
        break;
      }
    }
  }

  // The end of the sitting: its words with the changes they taught, "Review
  // them now" and "Learn 5 more forms".
  function showFormsSummary(waiting) {
    showLearnMessage('', false);
    page.classList.add('learn-summary');
    const other = otherScriptName();
    const heading = document.createElement('h2');
    heading.className = 'done-heading';
    fillMixed(
      heading,
      t(other === 'simplified' ? 'learnForms.summarySimplified' : 'learnForms.summaryTraditional', {
        count: formsBatch.items.length,
      }),
      other,
    );
    const list = summaryList(formsBatch.items, formsContextOf(formsBatch.items[0].word));
    const next = document.createElement('p');
    next.className = 'done-next';
    next.textContent = t('review.summaryCards');
    doneMessage.replaceChildren(heading, list, next);
    reviewNowButton.hidden = false;
    learnNextButton.textContent = t('learnForms.learnMore', { count: Math.min(FORMS_PER_SITTING, waiting) });
    learnNextButton.classList.remove('primary');
    learnNextButton.hidden = waiting === 0;
  }

  // In Review with nothing due: "Learn 简体字 forms · 12" under "Learn new
  // words", while forms wait (main.js opens Learn on them).
  function offerForms(on) {
    const count = on ? formsWaiting().length : 0;
    learnFormsButton.hidden = count === 0;
    if (count > 0) {
      const other = otherScriptName();
      fillMixed(
        learnFormsButton,
        t(other === 'simplified' ? 'learnForms.reviewButtonSimplified' : 'learnForms.reviewButtonTraditional', { count }),
        other,
      );
    }
  }

  // The chooser's entry for the forms, in Learn while there are some (or
  // they are being learned): { id, label, note, script, title }, or null.
  function formsEntry() {
    if (mode !== 'learn' || settings.otherScript === 'off' || !forms.loaded()) {
      return null;
    }
    const count = formsWaiting().length;
    if (count === 0 && !learningForms) {
      return null;
    }
    const other = otherScriptName();
    return {
      id: FORMS_CHOICE,
      label: t(other === 'simplified' ? 'learnForms.entrySimplified' : 'learnForms.entryTraditional'),
      note: t('learnForms.toLearn', { count }),
      script: other,
      title: t('learnForms.chooserTitle'),
    };
  }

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

  // The end of Review (UX review, 2026-10-17; the owner said yes to it): a
  // heading, how many cards were reviewed today, when the next comes and how
  // many more today and tomorrow, and the words waiting in Learn. A small
  // screen of its own, with room for more later (a streak, the rabbit).
  function doneSummary(plan, now, waiting) {
    const line = (text, className) => {
      const element = document.createElement('p');
      element.textContent = text;
      if (className) {
        element.className = className;
      }
      return element;
    };
    const heading = document.createElement('h2');
    heading.className = 'done-heading';
    heading.textContent = t('review.allDone');
    const parts = [heading];
    if (plan.reviewedToday > 0) {
      parts.push(line(t('review.reviewedToday', { count: plan.reviewedToday })));
    }
    const streak = settings.streaks ? streakLine(streakNow(now), streakGoal()) : '';
    if (streak) {
      parts.push(line(streak, 'done-streak'));
    }
    const coming = [describeWait(plan.nextDueAt, now)];
    if (plan.laterToday > 1) {
      // The next card is one of those later today.
      coming.push(t('review.laterToday', { count: plan.laterToday - 1 }));
    }
    if (plan.tomorrow > 0) {
      coming.push(t('review.tomorrow', { count: plan.tomorrow }));
    }
    parts.push(line(coming.join(' · '), 'done-next'));
    // Cards are ready but kept back by another card of their word, which
    // looks like a fault with only a few words (the owner, 2026-10-20, after
    // tester 3).
    if (plan.nextHeldBack) {
      parts.push(line(t('review.keptApart'), 'done-why'));
    }
    if (waiting) {
      parts.push(line(waiting));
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
  const startPanel = document.getElementById('review-start');
  const startCount = document.getElementById('review-start-count');
  const limitButtons = [...document.querySelectorAll('#review-limit-buttons [data-limit]')];
  const otherButton = document.getElementById('review-other-button');
  const otherForm = document.getElementById('review-other-form');
  const otherInput = document.getElementById('review-other-input');
  const moreButton = document.getElementById('review-more-button');
  // With no more cards to do than the smallest number offered, there is
  // nothing to choose, and Review starts at once.
  const SMALLEST_LIMIT = Math.min(...limitButtons.map((button) => Number(button.dataset.limit)));
  // { limit, done }: the number chosen (null for all) and the cards graded
  // since; null before anything is chosen.
  let sitting = null;

  function startSitting(limit) {
    sitting = { limit, done: 0 };
    startPanel.hidden = true;
    otherForm.hidden = true;
    showNext();
  }

  // The same screen asks before practicing all cards (see "Practice at the
  // end of Review"): what a choice starts.
  let startChosen = startSitting;
  const allButton = document.getElementById('review-all-button');
  allButton.addEventListener('click', () => startChosen(null));
  for (const button of limitButtons) {
    button.addEventListener('click', () => startChosen(Number(button.dataset.limit)));
  }
  otherButton.addEventListener('click', () => {
    otherForm.hidden = false;
    otherInput.focus();
  });
  otherForm.addEventListener('submit', (event) => {
    event.preventDefault(); // or the browser would reload the page
    const limit = Math.floor(Number(otherInput.value));
    if (limit >= 1) {
      startChosen(limit);
    }
  });
  moreButton.addEventListener('click', () => {
    if (round) {
      round.limit += round.step;
      showNext();
    } else {
      startSitting(sitting.limit);
    }
  });

  // The screen that asks; `total` is how many cards there are to do, and
  // `forPractice` true when they are to be practiced (see "Practice at the
  // end of Review").
  function showStart(total, forPractice = false) {
    startChosen = forPractice ? startAllRound : startSitting;
    allButton.textContent = t(forPractice ? 'review.practiceAllOfThem' : 'review.allButton');
    current = null;
    setFocus(false);
    offerListen(false);
    studyArea.hidden = true;
    donePanel.hidden = true;
    typeElement.textContent = '';
    startCount.textContent = t(forPractice ? 'review.practiceStartCount' : 'review.startCount', { count: total });
    // Only numbers smaller than what there is to do.
    for (const button of limitButtons) {
      button.hidden = Number(button.dataset.limit) >= total;
    }
    startPanel.hidden = false;
  }

  // ---- Practice at the end of Review ----
  //
  // With all of today's cards done, "Practice again" goes through them once
  // more, those missed today first; at the end of that, "Practice all my
  // cards" goes through every card, the most likely to be forgotten first,
  // asking how many first as Review does (tester 4, 2026-10-27: with few
  // cards the day was over too soon; the owner chose this). It is practice:
  // nothing is saved, the schedule, the Progress tab and the streak are
  // untouched, and "Next card" takes the grades' place. Cards that come due
  // meanwhile wait for Review, which comes back when practice ends or Review
  // is left.
  //
  // { which: 'today' or 'all', cards: [{ word, type, card }] in order,
  //   done: how many went by, limit: how many to do (all of them, or the
  //   number chosen), step: the number chosen, for "Keep going" }, or null.
  let round = null;
  const practiceRoundButton = document.getElementById('practice-round-button');
  const practiceAllButton = document.getElementById('practice-all-button');
  const roundBackButton = document.getElementById('round-back-button');

  // The cards to practice; nothing when the reviews are not read yet, only
  // for a moment as the app starts.
  async function cardsToPractice(which) {
    await reviewsReading;
    const now = Date.now();
    const dayStart = startOfStudyDay(now);
    const missedToday = new Set(
      reviewTimes
        .filter((review) => review.time >= dayStart && review.grade === AGAIN && !review.markedKnown)
        .map((review) => review.cardId),
    );
    return practiceCards(studyWords(), data.cards(), now, {
      which,
      missedToday,
      retrievability: (card) => retrievability(card.fsrsState, now),
      catalog: reviewCatalog,
    });
  }

  // Whether any card was reviewed today, which "Practice again" goes through.
  function reviewedToday() {
    return (
      practiceCards(studyWords(), data.cards(), Date.now(), {
        which: 'today',
        catalog: reviewCatalog,
      }).length > 0
    );
  }

  async function startRound(which, limit = null) {
    const chosen = await cardsToPractice(which);
    round = { which, cards: chosen, done: 0, limit: limit ?? chosen.length, step: limit };
    startPanel.hidden = true;
    otherForm.hidden = true;
    showNext();
  }

  // All cards: as many as chosen on the screen that asks (startChosen).
  function startAllRound(limit) {
    return startRound('all', limit);
  }

  // All cards, asking how many first when there are many, as Review does.
  async function practiceAll() {
    const total = (await cardsToPractice('all')).length;
    if (settings.reviewStart && total > SMALLEST_LIMIT) {
      round = null;
      // The end of Review looks again every few seconds: not over this.
      clearTimeout(recheckTimer);
      donePanel.hidden = true;
      showStart(total, true);
      return;
    }
    startRound('all');
  }

  // "Practice again" goes through today's cards; with none reviewed today it
  // is "Practice my cards", and goes through all of them.
  practiceRoundButton.addEventListener('click', () => (reviewedToday() ? startRound('today') : practiceAll()));
  practiceAllButton.addEventListener('click', practiceAll);
  roundBackButton.addEventListener('click', () => {
    round = null;
    showNext();
  });

  // The next card to practice, or the end of practice.
  async function showRoundCard() {
    const entry = round.cards[round.done];
    if (!entry || round.done >= round.limit) {
      showRoundEnd();
      return;
    }
    // The card as it is now (it may have been reviewed since practice began).
    // A weak character's has none (practiceCharacters).
    current = { ...entry, card: entry.card ? (data.cards().get(entry.card.id) ?? entry.card) : null };
    practicing = true;
    setFocus(true);
    donePanel.hidden = true;
    studyArea.hidden = false;
    showScriptFlag(current.word);
    showPartsFor(current.type);
    offerListen(current.type === 'writing' || current.type === 'meaning');
    showRoundLabel();
    if (current.type === 'writing') {
      if ((await showWritingCard()) === false) {
        noStrokeData(current.word);
        round.done += 1;
        showNext();
      }
    } else if (current.type === 'tone') {
      showToneCard();
    } else {
      showRecallCard(current.type);
    }
  }

  // "Writing · practice 3/12" above the card, or where that would take two
  // lines and move the card down (a sentence's or a radical's on a phone),
  // "Practice · 3/12": the card itself shows its kind. Measured with Edit
  // beside it, which comes once the card is answered.
  function showRoundLabel() {
    const number = round.done + 1;
    const count = Math.min(round.limit, round.cards.length);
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

  function showRoundEnd() {
    current = null;
    practicing = false;
    setFocus(false);
    offerListen(false);
    studyArea.hidden = true;
    typeElement.textContent = '';
    const heading = document.createElement('h2');
    heading.className = 'done-heading';
    heading.textContent = t('review.practiceDone');
    const line = document.createElement('p');
    line.textContent = t('review.practicedCount', { count: round.done });
    doneMessage.replaceChildren(heading, line);
    const left = round.cards.length - round.done;
    // Today's cards done: on to all of them. A number of all of them done,
    // with more left: as many again.
    practiceAllButton.hidden = round.which !== 'today';
    if (round.which === 'all' && left > 0) {
      moreButton.textContent = t('review.moreButton', { count: Math.min(round.step, left) });
      moreButton.hidden = false;
    }
    roundBackButton.hidden = false;
    donePanel.hidden = false;
  }

  // Works out what is next and puts it on screen.
  // Each call of showNext and of activate, counted, so that one which waited
  // can tell whether another came since.
  let showNextCalls = 0;
  let activations = 0;
  async function showNext() {
    showNextCalls += 1;
    clearTimeout(recheckTimer);
    lookingBack = null;
    left = null;
    if (!active) {
      return;
    }
    practicing = false;
    atEnd = false;
    stopFlows();
    endLesson();
    hideGrades();
    learnNextButton.hidden = true;
    learnNextButton.classList.add('primary');
    reviewNowButton.hidden = true;
    learnStrip.hidden = true;
    typeElement.classList.remove('for-screen-readers');
    page.classList.remove('learn-summary');
    offerAdding(false);
    lessonBackButton.hidden = true;
    lookBackButton.hidden = true;
    meaningElement.textContent = '';
    pinyinElement.hidden = true;
    pinyinButton.hidden = true;
    startPanel.hidden = true;
    moreButton.hidden = true;
    practiceRoundButton.hidden = true;
    practiceAllButton.hidden = true;
    roundBackButton.hidden = true;
    if (round && mode === 'review') {
      showRoundCard();
      return;
    }
    if (mode === 'learn') {
      showNextToLearn();
      return;
    }
    if (mode === 'lesson') {
      startRepeat();
      return;
    }
    justLearned = null;
    const now = Date.now();
    const studied = studyWords();
    const plan = planSession(studied, data.cards(), now, {
      newWordsPerDay: goalForToday(),
      // Every kind: hasCardType says which are switched on, since
      // sentences have settings of their own.
      enabledTypes: CARD_TYPES,
      catalog: reviewCatalog,
      beyondLeechBudget: beyondLeechBudget(),
    });
    const total = plan.dueCount + plan.newCardCount;
    // The chooser's count of cards in the other script, kept up to date.
    if (settings.otherScript !== 'off') {
      showDeckChoice();
    }
    if (plan.next && !sitting) {
      if (settings.reviewStart && total > SMALLEST_LIMIT) {
        countsElement.textContent = '';
        showStart(total);
        return;
      }
      sitting = { limit: null, done: 0 };
    }
    // The number chosen has been reviewed, with cards still to do.
    const limitReached = Boolean(plan.next) && sitting.limit !== null && sitting.done >= sitting.limit;
    // The end of Review shows the streak, which needs the reviews: just
    // after the app started, they may still be being read.
    if (settings.streaks && !reviewsRead && (limitReached || !plan.next)) {
      const asked = showNextCalls;
      await reviewsReading;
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

    if (limitReached) {
      current = null;
      setFocus(false);
      offerListen(false);
      studyArea.hidden = true;
      typeElement.textContent = '';
      const heading = document.createElement('h2');
      heading.className = 'done-heading';
      heading.textContent = t('review.limitDoneHeading', { count: sitting.done });
      const still = document.createElement('p');
      still.textContent = t('review.stillToReview', { count: total });
      const parts = [heading, still];
      const streak = settings.streaks ? streakLine(streakNow(now), streakGoal()) : '';
      if (streak) {
        const line = document.createElement('p');
        line.className = 'done-streak';
        line.textContent = streak;
        parts.push(line);
      }
      doneMessage.replaceChildren(...parts);
      moreButton.textContent = t('review.moreButton', { count: Math.min(sitting.limit, total) });
      moreButton.hidden = false;
      // Not "Learn new words": with cards still to do, keeping going is
      // the one main button here.
      lookBackButton.hidden = graded.length === 0;
      donePanel.hidden = false;
      // The end of Review, as when all cards are done (streakScreen.js).
      atEnd = true;
      return;
    }

    if (!plan.next) {
      current = null;
      setFocus(false);
      offerListen(false);
      studyArea.hidden = true;
      typeElement.textContent = '';
      // The app starts with no words at all, and words wait to be learned.
      const waiting =
        plan.waitingCount > 0
          ? ` ${t('review.waitingInLearn', { count: plan.waitingCount })}`
          : '';
      if (data.words().length === 0) {
        doneMessage.textContent = t('review.noWordsYet');
      } else if (studied.length === 0) {
        doneMessage.textContent = t('review.deckEmpty');
      } else if (plan.waitingCount === studied.length) {
        doneMessage.textContent = t('review.nothingToReview') + waiting;
      } else {
        // Review looks again every few seconds: put the summary in only
        // when it has changed, or it would be read out again each time.
        // The end of Review, after studying (the streak screen's moment).
        atEnd = true;
        const summary = doneSummary(plan, now, waiting.trim());
        const fresh = document.createElement('div');
        fresh.append(...summary);
        if (fresh.innerHTML !== doneMessage.innerHTML) {
          doneMessage.replaceChildren(...fresh.childNodes);
        }
      }
      // Learn is not in the menu (it is opened from a deck), so Review offers
      // the way there when words are waiting.
      learnNextButton.textContent = t('review.learnNewWords');
      learnNextButton.hidden = plan.waitingCount === 0;
      offerForms(mode === 'review' && data.words().length > 0);
      lookBackButton.hidden = !(mode === 'review' && graded.length > 0);
      // Practice once the cards are done, when there are cards (see
      // "Practice at the end of Review").
      practiceRoundButton.hidden = !(mode === 'review' && atEnd);
      practiceRoundButton.textContent = t(reviewedToday() ? 'review.practiceAgain' : 'review.practiceMyCards');
      offerAdding(data.words().length === 0);
      // The end of Review with words studied, as it comes up (not at each
      // look again): the moment for the message about keeping the words
      // (storageMessage.js).
      const arriving = donePanel.hidden;
      donePanel.hidden = false;
      if (arriving && data.words().length > 0 && studied.length > 0 && plan.waitingCount < studied.length) {
        document.dispatchEvent(new CustomEvent('screen-shown', { detail: 'reviewDone' }));
      }
      // Cards come back after a few minutes, so keep checking.
      recheckTimer = setTimeout(showNext, RECHECK_MS);
      return;
    }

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

    current = plan.next;
    stopwatch.start();
    setFocus(true);
    donePanel.hidden = true;
    studyArea.hidden = false;
    // With a set number of cards, which this one is: "Writing · 3/100". (On
    // the kind of card, since the counts line is put away while a card is
    // up; short, or a sentence's label takes two lines on a phone.)
    typeElement.textContent = sitting.limit
      ? t('review.labelOfLimit', { label: labelFor(current.word, current.type), number: sitting.done + 1, limit: sitting.limit })
      : labelFor(current.word, current.type);
    showScriptFlag(current.word);
    showPartsFor(current.type);
    offerListen(current.type === 'writing' || current.type === 'meaning');

    if (current.type === 'writing') {
      // A writing card that is new starts with its lesson, unless the word
      // was just taught in the Learn tab.
      // (Not a sentence: tracing its characters would teach little.)
      // A writing card in the other script is new writing too.
      if (settings.lessons && !current.card && !isSentence(current.word) && (current.other || !catalog.taughtInLearn(current.word, data.cards()))) {
        lesson = { steps: stepsFor(current.word, false), index: 0 };
      }
      const shown = current;
      const started = lesson ? await showLessonStep() : await showWritingCard();
      // (null, or `current` changed: another card came up while this one's
      // stroke data loaded, and it is shown instead.)
      if (started === false && current === shown) {
        noStrokeData(current.word);
        showNext();
      }
    } else if (current.type === 'tone') {
      showToneCard();
    } else {
      showRecallCard(current.type);
    }
  }

  // While Review or Learn is being opened (activate), waiting for the
  // changes asked for to be in place: it shows a card of its own from them.
  let opening = 0;

  // "I know this word" waiting for Undo is saved before the words are read
  // again, or what is read would bring the word back unlearned.
  data.beforeReading(() => commitKnown());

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
      readReviewsIfChanged(); // not waited for
    }
    ensureForms(); // not waited for
    // A word removed or renamed (gone under its old ID) is forgotten here
    // too, unless Review is being opened, which chooses its card afresh.
    if (opening === 0 && (notice.everything || notice.gone.length > 0)) {
      forgetGoneWords();
    }
  });

  return {
    // The reviews held here (reviewTimes), for the Progress tab
    // (progressPanel.js), read again first if some were saved that are not
    // held (readReviewsIfChanged); waits for the reading after startup.
    // Reading the owner's 190,000 again each time the tab opened took 3.4 s
    // at tablet speed (the speed review, 2026-12-03). Not to be changed.
    async heldReviews() {
      readReviewsIfChanged();
      await reviewsChecked;
      return reviewTimes;
    },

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
    async activate(newMode = 'review', { word = null, forms: onForms = false, characters = null } = {}) {
      activations += 1;
      active = true;
      mode = newMode;
      repeatedWord = word;
      learningForms = mode === 'learn' && onForms;
      formsBatch = null;
      endFormsLesson();
      // The style sheet centers the kind of card in Learn (main.learning),
      // and in a lesson repeated, which looks the same.
      page.classList.toggle('learning', mode === 'learn' || mode === 'lesson');
      // A lesson repeated has no deck or counts: it is one word's.
      countsRow.hidden = mode === 'lesson';
      tappedSinceArriving = false;
      justLearned = null;
      // Opening Learn starts today's words afresh (firstBatch).
      batch = null;
      // Opening Review asks again how many cards to review.
      if (mode === 'review') {
        sitting = null;
      }
      // Leaving Review ends practice.
      round = null;
      if (mode === 'review' && characters?.length > 0) {
        round = { which: 'chars', cards: characters, done: 0, limit: characters.length, step: null };
      }
      opening += 1;
      try {
        await data.settled();
      } finally {
        opening -= 1;
      }
      showDeckChoice(); // the deck studied may have been chosen on its page
      const shown = showNext();
      // Back to studying the same study day, the streak screen not yet seen
      // (after the app was closed, say): now, before the next card.
      if (mode !== 'lesson') {
        if (reviewsRead) {
          showStreakIfWaiting();
        } else {
          // Just after the app started: once the reviews are read, unless
          // the card has been touched by then.
          const activated = activations;
          reviewsReading.then(() => {
            if (activated === activations && active && !tappedSinceArriving) {
              showStreakIfWaiting();
            }
          });
        }
      }
      return shown;
    },

    // The streak screen if it is waiting, at a pause: when the menu is opened
    // (the owner, 2026-10-19). then: what to do once it is closed. True if
    // it was shown (and then will be done), false if not.
    showStreakIfWaiting,

    // How many words wait in Learn for the deck studied (the menu shows it).
    waitingToLearn() {
      return learnCounts().waiting;
    },

    // Leaves the page ready for Free practice, which uses the writing parts.
    deactivate() {
      lookingBack = null;
      left = null;
      setFocus(false);
      page.classList.remove('learning');
      countsRow.hidden = false;
      showNotice('');
      offerListen(false);
      active = false;
      practicing = false;
      round = null;
      // The card is put away unanswered; its time is not kept.
      stopwatch.stop();
      clearTimeout(recheckTimer);
      stopFlows();
      donePanel.hidden = true;
      startPanel.hidden = true;
      learnNextButton.hidden = true;
      reviewNowButton.hidden = true;
      learnFormsButton.hidden = true;
      learningForms = false;
      endFormsLesson();
      learnStrip.hidden = true;
      typeElement.classList.remove('for-screen-readers');
      page.classList.remove('learn-summary');
      hideLearnedPill();
      lookBackButton.hidden = true;
      practiceRoundButton.hidden = true;
      practiceAllButton.hidden = true;
      roundBackButton.hidden = true;
      offerAdding(false);
      studyArea.hidden = false;
      endLesson();
      showScriptFlag(null);
      showPartsFor('writing');
      hideGrades();
    },

    // Free practice of a tone, pinyin or meaning card. Call deactivate() first.
    practice,

    // Works out the next card afresh, e.g. after a setting changed.
    refresh() {
      // The goal may have changed: today's first words are worked out again
      // ("Learn 5 more" stays as many as it said).
      if (batch?.first) {
        batch = null;
      }
      // The setting switched off while the forms were learned: back to words.
      if (settings.otherScript === 'off' && learningForms) {
        learningForms = false;
        endFormsLesson();
      }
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
      if (active && mode === 'review' && !round && current === null && lookingBack === null) {
        return showNext();
      }
    },
  };
}
