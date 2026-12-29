// Looking back at cards already graded, in Review.
//
// The ‹ arrow on a card goes back to the cards graded before it in this
// sitting of Review, the newest first, up to LOOK_BACK_LIMIT (the owner, 2026-10-21: "the last 10 or so cards I've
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
//
// Out of review.js since 2026-12-27 (docs/cards.md). Review tells it of each
// card graded (remember) and stays in charge of the card up now, which it
// hands over to be set aside and takes back (answer).

import { gradeOptions, gradeButtons, gradeFor } from './scheduler.js';
import { suggestGrade, suggestToneGrade, formatInterval } from './session.js';
import { showPastCard } from './pastCard.js';
import { freshTaps } from './freshTap.js';
import { t } from './text.js';

const LOOK_BACK_LIMIT = 10;

// A character's verdict turned, on a writing or tone card looked back at: the
// verdicts, the grade then suggested, and what else changes in the review.
export function turnedVerdict({ type, review }, index) {
  const passedPerChar = [...review.passedPerChar];
  passedPerChar[index] = !passedPerChar[index];
  const grade =
    type === 'tone'
      ? suggestToneGrade(passedPerChar)
      : suggestGrade({
          passedPerChar,
          suggestedPerChar: review.suggestedPerChar ?? [],
          hintPerChar: review.hintPerChar ?? [],
        });
  // A tone's verdict given by the learner is not a variant accepted.
  const variants = review.variantPerChar?.map((variant, each) => variant && each !== index);
  return { grade, passedPerChar, extra: variants ? { variantPerChar: variants } : {} };
}

// elements: those of the study area (review.js)
// flows:    { tone, recall }, paused while their card is set aside
// settings, data, history, log, stopwatch: as in review.js
// card:     the card on screen and what draws it (cardUp in review.js)
// answer:   { take(), giveBack(saved) }: the card up, how it was answered and
//           its grades, set aside and put back
// putUp(card): clears the study area and makes this the card on it
// showNotice(text): the line above the card
// goOn():   nothing more to look back at, and no card left: what is next
export function createLookBack(elements, { flows, settings, data, history, log, stopwatch, card, answer, putUp, showNotice, goOn }) {
  const {
    typeElement, meaningElement, pinyinElement, cardFace, gradeRow, noticeElement, scriptFlag,
    pinyinButton, wordRow, statusRow, writingRow, writingButtons, toneButtonRow, practiceAgainButton,
    verdictRow, strokeCountElement, editWordButton, leechTag, cardAboutButton, listenButton, cardsLeftElement, studyArea,
  } = elements;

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

  function remember(entry) {
    graded = [...graded, entry].slice(-LOOK_BACK_LIMIT);
  }

  // For the card about to be shown: going back to the cards before, or null
  // where there is none.
  function backToCard() {
    return graded.length > 0
      ? () => {
          // Already looking back: what is up is not the card to come back to.
          if (lookingBack !== null) {
            return;
          }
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
    verdictRow, strokeCountElement, editWordButton, leechTag, cardAboutButton, listenButton, cardsLeftElement, studyArea,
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
      answer: answer.take(),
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
    answer.giveBack(saved.answer);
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
    // A card left (setAside) keeps its time, paused; from the end of Review
    // there is none.
    if (!left) {
      stopwatch.stop();
    }
    putUp({ word: entry.word, type: entry.type, card: entry.card, ...(entry.other && { script: entry.script, other: true }) });
    const back = graded.length - index;
    // Short: "Sentence · writing · the card before" took two lines on a phone.
    typeElement.textContent = t('review.labelBack', { label: card.labelFor(entry.word, entry.type), count: back });
    card.showScriptFlag(entry.word);
    // On the card's face, whatever its kind.
    card.showPartsFor('meaning');
    // Above a writing or tone card, whose face has a square for each
    // character; the other kinds have the reading and meaning on their face.
    if (entry.type === 'writing') {
      card.showMeaning(entry.word, entry.withSentence ? entry.word[entry.script] : null, entry.script);
    } else if (entry.type === 'tone') {
      meaningElement.classList.remove('with-sentence');
      meaningElement.textContent = entry.word.definition;
      card.labelMeaning(entry.word);
    } else {
      meaningElement.textContent = '';
    }
    if (entry.type === 'writing' || entry.type === 'tone') {
      card.showPinyin();
    } else {
      pinyinElement.hidden = true;
    }
    pinyinButton.hidden = true;
    cardsLeftElement.hidden = true;
    card.offerListen(true);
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
        reading: card.readingOf(entry.word),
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
    card.showCardAbout();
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
    const { card: corrected, review } = await log.correct(entry, value, passedPerChar, extra);
    data.keep({ cards: [corrected] });
    entry.card = corrected;
    entry.review = review;
    history.correct(review);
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
    const { grade, passedPerChar, extra } = turnedVerdict(entry, index);
    await correct(entry, gradeFor(grade, settings.gradeButtons), passedPerChar, extra);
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
    goOn();
  }

  // A tap on the face of a card looked back at goes on (the arrows and the
  // squares keep their taps to themselves).
  cardFace.addEventListener('pointerup', () => {
    if (lookingBack !== null && pastTaps.isFresh()) {
      lookForward();
    }
  });

  // Stops looking back, the card left forgotten: another screen comes.
  function leave() {
    lookingBack = null;
    left = null;
  }

  return {
    isOn: () => lookingBack !== null,
    // The card looked back at (an entry of `graded`), or null.
    entry: () => (lookingBack !== null ? graded[lookingBack] : null),
    // Whether there is any card to look back at.
    hasCards: () => graded.length > 0,
    remember,
    backToCard,
    leave,

    // From the end of Review, where there is no card to tap ‹ on.
    fromEnd() {
      left = null;
      lookBackAt(graded.length - 1);
    },

    // One whose card is gone (started over): its review can't be corrected.
    forget(entry) {
      graded = graded.filter((each) => each !== entry);
    },

    // The card up was suspended or started over: back to the card left when
    // looking back, if any, otherwise on to the next card.
    leaveCard() {
      if (lookingBack !== null && left) {
        bringBack(left);
        return;
      }
      leave();
      goOn();
    },

    // Forgets the cards of words not in `present` (a Set of word IDs). True
    // if there were any, or the card left is one, while looking back: where
    // one was is then lost.
    keepOnly(present) {
      const gone = graded.some((entry) => !present.has(entry.word.id)) || Boolean(left && !present.has(left.answer.current.word.id));
      graded = graded.filter((entry) => present.has(entry.word.id));
      return gone && lookingBack !== null;
    },
  };
}
