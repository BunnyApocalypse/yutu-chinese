// Writing a word: one character after another in the writing area, with the
// row of slots, the status line and the Clear / Outline / Animate / Next
// buttons. Used by both Review and Free practice; each tells the flow what to
// do when the word is finished.
//
// In Review each character also gets a verdict, passed or missed. The flow
// proposes one as soon as the character is finished, colors its slot green or
// red, and the slot can be tapped to overrule it; between characters, two
// buttons in the grades' place do the same (verdictButtons).

import { createQuiz } from './quiz.js';
import { loadCharData } from './charData.js';
import { t } from './text.js';
import { freshTaps } from './freshTap.js';

// As big as fits on the screen, leaving room for everything above and below.
function chooseSize() {
  // 32 for the page's margins. The arrows go over the area's edges when the
  // width is what limits it (see arrowsBeside).
  const fitsWidth = window.innerWidth - 32;
  // The writing area has one size, and everything else has fixed room
  // above and below it, so that the area never moves or changes size from
  // one card or one step of a lesson to the next (the owner's rule,
  // 2026-10-13). ROOM_ABOVE_BELOW is that room (roomAboveBelow). Above a
  // phone's size it grows with the area, as the meaning does: solved for
  // the size at which the two together fill the height.
  let fitsHeight = window.innerHeight - roomAboveBelow(0);
  if (fitsHeight > FACE_BASE) {
    fitsHeight = Math.floor((fitsHeight + ZOOMED_ROOM) / (1 + ZOOMED_ROOM / FACE_BASE));
  }
  // Up to the same largest size as in two columns: until 2026-10-25 it
  // stopped at 640, which left a third of an upright tablet empty (the owner).
  const oneColumn = Math.max(200, Math.min(fitsWidth, fitsHeight, AREA_MAX));
  // Held sideways (a tablet or phone in landscape, a computer), the area can
  // be much bigger in a column of its own, beside everything else (the
  // owner, 2026-10-17: "we wont be able to stop people from going into
  // landscape"). Only where that gains clearly, and never on an upright
  // screen.
  const twoColumns = Math.min(window.innerHeight - WIDE_ROOM_ABOVE_BELOW, window.innerWidth - 32 - WIDE_SIDE_COLUMN, AREA_MAX);
  wide = window.innerWidth > window.innerHeight && twoColumns >= oneColumn + 60;
  return wide ? twoColumns : oneColumn;
}

// The room kept above and below the area in one column (see chooseSize),
// measured with the tabs put away (see "Focus" in review.js) on a 360×640
// phone, in the step of a lesson that needs the most: 301 (2026-10-27).
//   above: the kind of card, the reading, the meaning (one line), a
//          lesson's note with "I know this word" (one line), and the row
//          of slots with the status line beside them. Each keeps its room
//          when empty. The line saying a word is in another script lies
//          over the area (style.css).
//   below: one row of buttons, never two (Clear, Show outline and Animate;
//          the grades; a lesson's "Next step"; the tone buttons), and
//          main's padding and gap.
// Until 2026-10-27 it was 380, with a second row below ("Practice again"
// under the grades, the tools under them while practicing, "Next step"
// under the tone buttons) and the script's line above: a 360×640 phone's
// area was 260px where its width allows 328 (the owner: "if the canvas
// isn't optimally large on small phones then thats a problem").
// The area is the point of the app: if a row is added, find its room in
// the rows there are, do not raise this number.
const ROOM_ABOVE_BELOW = 305;
// OpenDyslexic's lines are taller, and its status line is under the slots
// (style.css): as much more for it (font.js). 336 measured, with a lesson's
// note on two lines.
const DYSLEXIC_ROOM = 40;
// On an area bigger than a phone's (FACE_BASE), the meaning above it grows
// with it (--meaning-zoom): its line needs this much more room for each
// time FACE_BASE more (328 measured on a tablet at 1.9 times, 2026-10-27).
const ZOOMED_ROOM = 30;
const FACE_BASE = 400;

// The room above and below an area of `size` in one column.
function roomAboveBelow(size) {
  const font = document.documentElement.dataset.font === 'dyslexic' ? DYSLEXIC_ROOM : 0;
  return ROOM_ABOVE_BELOW + font + ZOOMED_ROOM * Math.max(0, size / FACE_BASE - 1);
}
// The area's largest size, in one column or two.
const AREA_MAX = 760;
// How much taller than one line the meaning above the card may be, where the
// screen has the height to spare: three lines at the smaller size
// (meaningFit.js; the owner, 2026-10-25).
const MEANING_EXTRA_MAX = 45;
// The layout in two columns (style.css, data-layout="wide"): the room above
// and below the area (main's padding and a little), and the width of the
// column beside it with its gap.
const WIDE_ROOM_ABOVE_BELOW = 40;
const WIDE_SIDE_COLUMN = 360 + 24;
// Whether chooseSize chose two columns.
let wide = false;

// Whether the arrows fit beside an area of `size`, in the margins left over:
// on a tablet or a computer, where the area is as big as it gets or limited
// by the height (the owner, 2026-10-17). Otherwise they go over its edges.
// --arrow-room in style.css is the room they need beside it.
function arrowsBeside(size) {
  const arrowRoom = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--arrow-room')) || 0;
  // In two columns the other column is beside the area: over its edges.
  return !wide && window.innerWidth - 32 - size >= arrowRoom;
}

// Draws the 米字格 guide lines (two diagonals, one vertical, one horizontal).
function drawGrid(svg, size) {
  const half = size / 2;
  const lines = [
    [0, 0, size, size],
    [size, 0, 0, size],
    [half, 0, half, size],
    [0, half, size, half],
  ];
  for (const [x1, y1, x2, y2] of lines) {
    // SVG elements must be created with this namespace or the browser ignores them.
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    line.setAttribute('x1', x1);
    line.setAttribute('y1', y1);
    line.setAttribute('x2', x2);
    line.setAttribute('y2', y2);
    // A style rather than a plain value, so that the lines follow the light
    // or dark look by itself (theme.js).
    line.style.stroke = 'var(--grid)';
    line.setAttribute('stroke-dasharray', '6 6');
    svg.appendChild(line);
  }
}

// inLine: after "Practice · ", where English has no capital.
function describeMistakes(count, inLine = false) {
  if (count === 0) return t(inLine ? 'write.noMistakesInLine' : 'write.noMistakes');
  return t('write.mistakes', { count });
}

// "2nd", "3rd", "4th"… for "on the 2nd try".
function ordinal(number) {
  return t('write.ordinal', { count: number, ordinal: true });
}

function sum(numbers) {
  return numbers.reduce((total, number) => total + number, 0);
}

// elements: the page elements the flow controls:
//   writingArea, wordRow, statusElement, strokeCountElement, noteElement,
//   nextButton, restartButton, outlineButton, animateButton,
//   skipButton, backButton, verdictRow
//
// Returns { start, rebuild }.
export function createWordFlow(elements) {
  const {
    writingArea,
    wordRow,
    statusElement,
    strokeCountElement,
    noteElement,
    nextButton,
    restartButton,
    outlineButton,
    animateButton,
    skipButton,
    backButton,
    verdictRow,
  } = elements;

  // The word being written, as a list of characters, and where we are in it.
  let chars = [];
  let position = 0;
  // How many times start has been called: only the latest word is written.
  let wordsAsked = 0;
  // True once the current character has been completed.
  let charDone = false;

  // One entry per character, filled in as each is reached and finished:
  let strokesPerChar = []; // how many strokes it has
  let mistakesPerChar = []; // wrong strokes, over all attempts
  let hintPerChar = []; // a correct stroke was flashed as a hint
  let peekedPerChar = []; // the outline or animation was used, or it was
  //                         started over after the answer had been seen
  let suggestedPerChar = []; // the verdict the app proposed (true = passed)
  let passedPerChar = []; // the verdict that stands (true = passed)
  let orderPerChar = []; // 'moe' or 'mainland' where a character has two
  //                        accepted stroke orders ('other' for a 方 with its
  //                        ノ before its ㇆), otherwise null
  let skippedPerChar = []; // true where the character was skipped, not written
  let finishedPerChar = []; // true once the character has been written or skipped
  let drawingPerChar = []; // a copy of the raw input as each character was
  //                          finished (quiz.drawing), for looking back at the
  //                          card once graded (pastCard.js)
  let retriesPerChar = []; // where starting again wipes the slate: how many
  //                          times it was started again after a mistake or a
  //                          hint, so that "✓ 2nd try" can say it was not
  //                          right at first (tester 2, 2026-10-17)

  // Mistakes on the current character so far in this attempt, and mistakes
  // from earlier attempts at it (before Clear or Animate was pressed).
  // Starting over doesn't wipe the slate.
  let currentMistakes = 0;
  let carriedMistakes = 0;

  // After a character is finished, tapping the writing area moves on, like
  // the Next button, but only with a touch begun after it was finished
  // (freshTap.js): the last stroke is not also the tap that moves on.
  const taps = freshTaps(writingArea);

  let outlineVisible = false;

  // Practicing the character on screen again after the word was finished
  // (options.practiceWhenDone, Review; the owner, 2026-10-17: "I need to
  // practice this one a few times to make sure that it stays in my head").
  // Nothing written while practicing changes what is known about the word:
  // its mistakes, hints, verdicts and suggested grade stay as they were, and
  // a tap on the writing area does not move on.
  let practicing = false;
  let quiz = null;

  // Tracing a leech's missed characters once the word is finished (trace();
  // cardLeechHelp.js; the owner, 2026-12-01): each is practiced in turn over its
  // outline, its next stroke shown, which changes nothing, as practicing
  // does; then (the owner, 2026-12-10) each traced one is written once from
  // memory, in the same order: no outline, no next stroke shown, the
  // character itself out of sight. null when not tracing; otherwise
  // { phase, queue, toRecall, number, total, peeked, again, onChar,
  // onCount, onPhase, onDone }: 'trace' or 'memory'; the positions still to
  // go in this phase, and those to write from memory after tracing; which
  // of how many is on screen ("trace 1 of 2"); whether the outline was
  // shown while writing from memory (then the character is written again,
  // "again" set, until it is written without it; the owner, 2026-12-10);
  // and what to tell Review. A character marked right meanwhile is traced
  // and asked no more (untrace).
  let tracing = null;

  // What the current mode wants; see start().
  let options = {};

  // Shows the word's progress: finished characters are revealed (green or red
  // if they have a verdict), the current one is marked, and the ones still to
  // come are placeholders.
  //
  // A finished character with a verdict is a button: tapping it overrules the
  // verdict the app proposed (passed becomes missed and the other way round).
  // A word of one character has no row of slots; its grade is its verdict
  // (see grade() in review.js). Until 2026-10-14 two buttons beside the status
  // line, Missed and Got it, did this for the character just written.
  function renderWordRow() {
    wordRow.replaceChildren();
    wordRow.classList.toggle('single', chars.length === 1);
    chars.forEach((char, index) => {
      // Written from memory after tracing: its box empty, as not yet written.
      const finished = Boolean(finishedPerChar[index]) && !recalling(index);
      const hasVerdict = finished && passedPerChar[index] !== undefined;
      const slot = document.createElement(hasVerdict ? 'button' : 'span');
      const preview = !finished && Boolean(options.showCharacters);
      slot.textContent = finished || preview ? char : '·';
      slot.className = 'slot';
      slot.classList.toggle('preview', preview);
      // Passed only after starting again: the badge says on which try.
      const retried = hasVerdict && passedPerChar[index] && retriesPerChar[index] > 0;
      if (hasVerdict) {
        slot.type = 'button';
        const verdict = passedPerChar[index]
          ? retried
            ? t('write.gotItOnTry', { ordinal: ordinal(retriesPerChar[index] + 1) })
            : t('write.gotIt')
          : t('write.missed');
        slot.title = t('write.slotTitle', { char, verdict });
        slot.setAttribute('aria-label', slot.title);
        slot.addEventListener('click', () => setVerdict(index, !passedPerChar[index]));
      }
      if (index === position) {
        slot.classList.add('current');
      }
      if (hasVerdict) {
        slot.classList.add(passedPerChar[index] ? 'passed' : 'missed');
      }
      if (retried) {
        slot.classList.add('retried');
        slot.dataset.try = retriesPerChar[index] + 1;
      }
      if (skippedPerChar[index]) {
        slot.classList.add('skipped');
      }
      wordRow.appendChild(slot);
    });
    showArrows();
    renderVerdictButtons();
  }

  // Between the characters of a word in Review (options.verdictButtons):
  // "✕ 姓 missed" and "✓ 姓 right" for the character just written, in the
  // grades' place, the app's verdict pressed (the owner, 2026-10-21: in
  // 我姓王, 姓 written right but judged missed, and its box went unnoticed).
  // A tap changes the verdict, as a tap on its box does. After the last
  // character the grades take this place: its box, or the grade chosen, is
  // the way to overrule it.
  //
  // Meanwhile Clear, Show outline and Animate are put away, as under the
  // grades, leaving Next: with them, Next on its line and these two, a small
  // phone (360 by 640) had to scroll. A swipe up still writes the character
  // again.
  function renderVerdictButtons() {
    if (!options.verdictButtons) {
      verdictRow.hidden = true;
      return;
    }
    const show =
      chars.length > 1 &&
      charDone &&
      Boolean(finishedPerChar[position]) &&
      !skippedPerChar[position] &&
      passedPerChar[position] !== undefined &&
      !wordFinished();
    nextButton.parentElement.classList.toggle('tools-away', show);
    verdictRow.hidden = !show;
    if (!show) {
      verdictRow.replaceChildren();
      return;
    }
    const passed = passedPerChar[position];
    verdictRow.replaceChildren(verdictButton(false, !passed), verdictButton(true, passed));
  }

  // One of the two: `passed` says which verdict it gives, `pressed` whether
  // that is the verdict standing now (aria-pressed tells a screen reader).
  function verdictButton(passed, pressed) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `verdict ${passed ? 'passed' : 'missed'}`;
    button.setAttribute('aria-pressed', String(pressed));
    const mark = document.createElement('span');
    mark.className = 'verdict-mark';
    mark.setAttribute('aria-hidden', 'true');
    mark.textContent = passed ? '✓' : '✕';
    // The character in the slot row's language, so the right font shows it.
    const char = document.createElement('span');
    char.lang = wordRow.lang;
    char.textContent = chars[position];
    button.append(mark, ' ', char, ` ${t(passed ? 'write.right' : 'write.missed')}`);
    const index = position;
    button.addEventListener('click', () => {
      if (passedPerChar[index] !== passed) {
        setVerdict(index, passed);
      }
    });
    return button;
  }

  // The two arrows beside the writing area.
  //
  // Right: on the character being written, skip it (move past without
  // writing it, counted as passed), for when only another character of the
  // word needs the practice. On a character already written (practicing it,
  // or the word finished), simply go to the next one.
  //
  // Left: go to the character before, always (the owner, 2026-10-17: "If im
  // writing 小孩子 and i struggle remembering 孩, i might want to review the
  // full word before returning to 孩"). Written ones are practiced again
  // there, which changes nothing (see practicing); a skipped one is written
  // after all. Until 2026-10-17 it only undid a skip.
  //
  // Since there is no Next button between characters (2026-10-26), › on a
  // written character goes where a tap on the area goes: to the next one
  // still to write, while there is one (goOn).
  function canSkip() {
    // Tracing goes through its characters by itself (trace()).
    if (tracing) {
      return false;
    }
    if (finishedPerChar[position]) {
      return !wordFinished() || position < chars.length - 1;
    }
    return !charDone && chars.length > 1;
  }

  // The character the back arrow goes to, or -1 if there is none: the one
  // before; or this one, once it is finished, if it was skipped.
  function backTarget() {
    if (charDone && skippedPerChar[position]) {
      return position;
    }
    return position - 1;
  }

  // Back to the card before (Review, options.backToCard; the owner,
  // 2026-10-21): from the first character, where ‹ has no character to go
  // back to. Also once begun (the owner, 2026-10-31: "it shouldn't wipe and
  // it shouldn't ask"): Review sets this card aside as it is and brings it
  // back on coming forward again.
  function canGoBackACard() {
    return Boolean(options.backToCard) && backTarget() === -1;
  }

  function canGoBack() {
    return !tracing && (backTarget() !== -1 || canGoBackACard());
  }

  // Traces the next missed character (see tracing): practiced over its
  // outline, its next stroke shown. Hidden again when tracing ends, since
  // in Review the outline starts hidden (endTracing).
  function traceNext() {
    const index = tracing.queue.shift();
    position = index;
    charDone = false;
    practicing = true;
    tracing.number += 1;
    setOutlineVisible(true);
    tracing.onChar?.(chars[index], index);
    tracing.onCount?.(tracing.number, tracing.total);
    showCurrentCharacter();
  }

  // Writes a traced character from memory (see tracing): the outline
  // hidden, no stroke shown, its box empty. again: the same one once more,
  // after the outline was shown.
  function recallNext(again = false) {
    const index = again ? position : tracing.queue.shift();
    position = index;
    charDone = false;
    practicing = true;
    tracing.again = again;
    if (!again) {
      tracing.number += 1;
    }
    setOutlineVisible(false);
    tracing.peeked = false;
    tracing.onChar?.(chars[index], index);
    tracing.onCount?.(tracing.number, tracing.total);
    renderWordRow();
    showCurrentCharacter();
  }

  // On to what comes next while tracing: the next character of this phase,
  // writing the traced ones from memory, or the end.
  function tracingGoesOn() {
    if (tracing.queue.length > 0) {
      if (tracing.phase === 'trace') {
        traceNext();
      } else {
        recallNext();
      }
    } else if (tracing.phase === 'trace' && tracing.toRecall.length > 0) {
      tracing.phase = 'memory';
      tracing.queue = tracing.toRecall;
      tracing.toRecall = [];
      tracing.number = 0;
      tracing.total = tracing.queue.length;
      tracing.onPhase?.('memory');
      recallNext();
    } else {
      endTracing();
    }
  }

  // Whether the character at `index` is on screen to be written from
  // memory: its box stays empty meanwhile.
  function recalling(index) {
    return tracing?.phase === 'memory' && index === position && !charDone;
  }

  // A character marked right while tracing ("I wrote 大 right", or its box):
  // the one on screen goes on to the next, or ends tracing; one waiting is
  // taken out. True if the writing area moved on.
  function untrace(index) {
    tracing.toRecall = tracing.toRecall.filter((waiting) => waiting !== index);
    if (index === position && !charDone) {
      tracing.number -= 1;
      tracing.total -= 1;
      tracingGoesOn();
      return true;
    }
    const waiting = tracing.queue.indexOf(index);
    if (waiting !== -1) {
      tracing.queue.splice(waiting, 1);
      tracing.total -= 1;
      tracing.onCount?.(tracing.number, tracing.total);
    }
    return false;
  }

  // Tracing is over: every character traced and written from memory, or
  // "Skip" (stopTracing).
  // The character on screen is shown printed, in its verdict's color, as
  // after the word was written; Review brings back the grades (onDone).
  function endTracing() {
    if (!tracing) {
      return;
    }
    const { onDone } = tracing;
    tracing = null;
    // As once the word was written: a tap on the area (or Enter) goes on
    // with the suggested grade again. Left as practice, canGoOn would
    // refuse the tap, as it does after "Practice again".
    practicing = false;
    setOutlineVisible(false);
    quiz.setDemoStrokes(Boolean(options.demoStrokes));
    renderWordRow();
    if (!charDone) {
      charDone = true;
      taps.mark();
      quiz.reveal().then(() => quiz.showVerdict(passedPerChar[position]));
    }
    hideProgress();
    // Back to what it said once the word was written.
    statusElement.textContent =
      chars.length > 1 ? wordDoneStatus() : options.hideMistakes ? '' : describeMistakes(mistakesPerChar[0]);
    showArrows();
    onDone?.();
  }

  function showArrows() {
    skipButton.classList.toggle('unavailable', !canSkip());
    // Named for what it does now: on, or skipping the one being written.
    const onward = Boolean(finishedPerChar[position]);
    skipButton.setAttribute('aria-label', t(onward ? 'write.nextCharacter' : 'study.skipThisCharacter'));
    skipButton.title = t(onward ? 'write.nextCharacter' : 'study.skipThisCharacterCounts');
    backButton.classList.toggle('unavailable', !canGoBack());
    const label = t(backTarget() === -1 && canGoBackACard() ? 'write.backToCard' : 'write.backToCharacter');
    backButton.setAttribute('aria-label', label);
    backButton.title = label;
  }

  // The stroke being written out of how many: "3/7". With hideStrokeCount
  // the text is still filled in (the browser tests read it), but not shown.
  // started: false before anything is drawn, when "No mistakes" would be
  // praise for nothing (UX review, 2026-10-16); mistakes in the word's
  // earlier characters are still shown then.
  function showProgress(strokeNumber, totalStrokes, started = true) {
    strokeCountElement.textContent = `${strokeNumber}/${totalStrokes}`;
    strokeCountElement.hidden = Boolean(options.hideStrokeCount);
    const mistakes = carriedMistakes + currentMistakes;
    const status = !started && mistakes === 0 ? t('write.firstStroke') : mistakesShown(mistakes);
    // While tracing, what to do: "Trace 家 once" (short, as below).
    if (tracing?.phase === 'memory') {
      statusElement.textContent = t(tracing.again ? 'write.fromMemoryAgain' : 'write.fromMemory');
      return;
    }
    if (tracing) {
      statusElement.textContent = t('write.trace', { char: chars[position] });
      return;
    }
    // While practicing, the line says so, so that it is not taken for the
    // card's own result; short, or on a small phone it wraps beside the
    // boxes and moves the writing area down.
    if (practicing) {
      statusElement.textContent =
        (!started && mistakes === 0) || options.hideMistakes
          ? t('write.practice')
          : t('write.practiceStatus', { status: describeMistakes(mistakes, true) });
      return;
    }
    statusElement.textContent = status;
  }

  // The count of mistakes on the status line, or nothing where the setting
  // keeps it out of sight (options.hideMistakes).
  function mistakesShown(count) {
    return options.hideMistakes ? '' : describeMistakes(count);
  }

  // The count is only for while a character is being written.
  function hideProgress() {
    strokeCountElement.textContent = '';
    strokeCountElement.hidden = true;
  }

  // Everything known about the word so far, for the mode's callbacks.
  function wordResult() {
    return {
      mistakes: sum(mistakesPerChar),
      mistakesPerChar: [...mistakesPerChar],
      passedPerChar: [...passedPerChar],
      suggestedPerChar: [...suggestedPerChar],
      hintPerChar: chars.map((char, index) => Boolean(hintPerChar[index])),
      orderPerChar: [...orderPerChar],
      skippedPerChar: chars.map((char, index) => Boolean(skippedPerChar[index])),
    };
  }

  // True once every character has been written or skipped.
  function wordFinished() {
    return chars.every((char, index) => finishedPerChar[index]);
  }

  // The next character still to be written: the first unfinished one after
  // the current position, or failing that the first one anywhere (after
  // going back, the unfinished ones can lie on either side).
  function nextUnfinished() {
    const isUnfinished = (index) => !finishedPerChar[index];
    const indexes = chars.map((char, index) => index);
    const after = indexes.filter((index) => index > position && isUnfinished(index));
    return after.length > 0 ? after[0] : indexes.find(isUnfinished);
  }

  const quizHandlers = {
    onStart({ totalStrokes }) {
      charDone = false;
      currentMistakes = 0;
      if (practicing) {
        carriedMistakes = 0;
        // A new try from memory: it counts if the outline stays hidden.
        if (tracing?.phase === 'memory') {
          tracing.peeked = outlineVisible;
        }
        // The way on stays where the word is finished (a lesson's "Next
        // step"); Review has none, its grades are the way on.
        nextButton.hidden = !(wordFinished() && options.continueLabel);
        renderWordRow(); // the arrows do nothing while practicing
        showProgress(1, totalStrokes, false);
        options.onPracticeStart?.();
        return;
      }
      strokesPerChar[position] = totalStrokes;
      // Starting the character (again) means it is being written after all.
      skippedPerChar[position] = false;
      finishedPerChar[position] = false;
      if (outlineVisible) {
        peekedPerChar[position] = true;
      }
      nextButton.hidden = true;
      renderWordRow();
      showProgress(1, totalStrokes, false);
      // A tip the first time, about the gestures on the writing area (tips.js).
      document.dispatchEvent(new CustomEvent('screen-shown', { detail: 'gestures' }));
      options.onCharStart?.();
    },
    onProgress({ strokesDone, totalStrokes, totalMistakes }) {
      currentMistakes = totalMistakes;
      // While the last stroke's completion is being reported, onComplete takes over.
      showProgress(Math.min(strokesDone + 1, totalStrokes), totalStrokes, strokesDone > 0 || totalMistakes > 0);
    },
    onComplete({ totalMistakes, hintShown, order }) {
      charDone = true;
      if (practicing) {
        taps.mark();
        hideProgress();
        statusElement.textContent = options.hideMistakes
          ? t('write.practice')
          : t('write.practiceStatus', { status: describeMistakes(totalMistakes, true) });
        // Back to the character still being written: a tap on the area, ›,
        // or a key (goOn), as after a real one.
        showArrows();
        renderVerdictButtons();
        if (tracing) {
          // The next missed character, or the end of tracing; written from
          // memory with the outline shown, the same one again. Not from
          // inside the quiz's own callback (docs/pitfalls.md, Hanzi Writer).
          const again = tracing.phase === 'memory' && tracing.peeked;
          setTimeout(() => {
            if (tracing) {
              again ? recallNext(true) : tracingGoesOn();
            }
          });
        } else if (wordFinished()) {
          options.onPracticeDone?.();
        }
        // The printed character keeps the color of the verdict that stands.
        return passedPerChar[position];
      }
      finishedPerChar[position] = true;
      orderPerChar[position] = order;
      // Before the quiz colors the printed character: your strokes alone.
      drawingPerChar[position] = quiz.drawing();
      taps.mark();
      mistakesPerChar[position] = carriedMistakes + totalMistakes;
      hintPerChar[position] = hintPerChar[position] || hintShown;

      if (options.judgeChar) {
        suggestedPerChar[position] = options.judgeChar({
          mistakes: mistakesPerChar[position],
          strokes: strokesPerChar[position],
          hintShown: Boolean(hintPerChar[position]),
          peeked: Boolean(peekedPerChar[position]),
        });
        passedPerChar[position] = suggestedPerChar[position];
        // A tip the first time a character is judged in a word of several,
        // which has a row of boxes to overrule a verdict with (tips.js).
        if (chars.length > 1) {
          document.dispatchEvent(new CustomEvent('screen-shown', { detail: 'verdict' }));
        }
      }
      afterCharFinished();
      // Returned to the quiz, which colors the printed character to match:
      // amber for right only after starting again. In Free practice there is
      // no verdict and this is undefined.
      return passedPerChar[position] && retriesPerChar[position] > 0 ? 'retried' : passedPerChar[position];
    },
    onAnimateStart() {
      showArrows();
      nextButton.hidden = true;
      hideProgress();
      statusElement.textContent = t('write.watch');
    },
    // A swipe up on the writing area (gestures.js).
    onWipe: startOver,
  };

  // The current character is finished (written, or skipped as the last one):
  // update the page and, at the end of the word, tell the mode.
  function afterCharFinished() {
    renderWordRow();
    hideProgress();
    statusElement.textContent = skippedPerChar[position]
      ? t('write.skipped')
      : options.hideMistakes
      ? ''
      : describeMistakes(mistakesPerChar[position]) +
        (passedPerChar[position] && retriesPerChar[position] > 0
          ? ` · ${t('write.onTry', { ordinal: ordinal(retriesPerChar[position] + 1) })}`
          : '');

    // On to the next character: a tap on the area, ›, or a key (goOn). No
    // Next button (the owner, 2026-10-26: it felt vestigial).
    if (!wordFinished()) {
      showArrows();
      return;
    }
    if (chars.length > 1) {
      statusElement.textContent = wordDoneStatus();
    }
    if (options.continueLabel) {
      nextButton.textContent = options.continueLabel;
      nextButton.hidden = false;
    }
    options.onWordDone?.(wordResult());
  }

  // The status line once a word of several characters is finished: "Word
  // done · 4 mistakes".
  function wordDoneStatus() {
    return options.hideMistakes
      ? t('write.wordDoneAlone')
      : t('write.wordDone', { status: describeMistakes(sum(mistakesPerChar), true) });
  }

  // The skip button: move past the current character and count it as passed.
  function skipChar() {
    if (!canSkip()) {
      return;
    }
    if (finishedPerChar[position]) {
      goTo(wordFinished() ? position + 1 : nextUnfinished());
      return;
    }
    skippedPerChar[position] = true;
    // Mistakes made before skipping still count toward the word.
    mistakesPerChar[position] = carriedMistakes + currentMistakes;
    orderPerChar[position] = null;
    if (options.judgeChar) {
      suggestedPerChar[position] = true;
      passedPerChar[position] = true;
    }

    finishedPerChar[position] = true;

    if (!wordFinished()) {
      position = nextUnfinished();
      showCurrentCharacter();
      return;
    }
    // Nothing is left to write: show this character, since the word is now
    // complete, and finish as if it had been written.
    charDone = true;
    taps.mark();
    quiz.reveal();
    afterCharFinished();
  }

  skipButton.addEventListener('click', skipChar);

  // The back button: return to the character that was skipped, to write it.
  function goBack() {
    const target = backTarget();
    if (target !== -1) {
      goTo(target);
    } else if (canGoBackACard()) {
      options.backToCard();
    }
  }

  // Moves to the character at `index`, by the arrows. Nothing about leaving
  // or returning is held against you:
  // - a character left before it is finished keeps the mistakes (and a
  //   hint) made on it so far, and its attempt goes on when it is reached
  //   again;
  // - a character already written is practiced (see practicing);
  // - a skipped one is written after all: the skip's verdict is forgotten,
  //   the mistakes made on it before it was skipped are kept.
  function goTo(index) {
    if (showsWritten(index)) {
      showWritten(index);
      return;
    }
    if (!finishedPerChar[position]) {
      mistakesPerChar[position] = carriedMistakes + currentMistakes;
      hintPerChar[position] = Boolean(hintPerChar[position]) || quiz.hintShownNow();
    }
    const wasPracticing = practicing;
    position = index;
    charDone = false;
    renderVerdictButtons();
    practicing = Boolean(finishedPerChar[index]) && !skippedPerChar[index];
    if (wasPracticing && !practicing) {
      options.onPracticeEnd?.();
    }
    if (skippedPerChar[index]) {
      passedPerChar[index] = undefined;
      suggestedPerChar[index] = undefined;
    }
    // Where the outline starts hidden (Review), it is shown for one
    // character only: left on, it showed on the next one too and counted
    // as peeking there (tester 4, 2026-10-21).
    if (options.hideOutline && outlineVisible) {
      setOutlineVisible(false);
    }
    const soFar = practicing ? 0 : mistakesPerChar[index] || 0;
    showCurrentCharacter();
    carriedMistakes = soFar;
  }

  // Once the word is finished in Review (practiceWhenDone), the arrows to a
  // character written show it as it was written, its grades staying under
  // it, rather than starting it over as practice (the owner, 2026-12-01:
  // back after tracing a leech gave an empty "Practice" box with no grades,
  // "like a liminal space"; they chose this from four ways). "Practice
  // again" or a swipe up writes it again (startOver). Not for one skipped,
  // which is written after all, as before.
  function showsWritten(index) {
    return (
      Boolean(options.practiceWhenDone) &&
      wordFinished() &&
      Boolean(finishedPerChar[index]) &&
      !skippedPerChar[index] &&
      drawingPerChar[index] !== undefined
    );
  }

  function showWritten(index) {
    const wasPracticing = practicing;
    position = index;
    practicing = false;
    charDone = true;
    taps.mark();
    if (options.hideOutline && outlineVisible) {
      setOutlineVisible(false);
    }
    hideProgress();
    statusElement.textContent =
      chars.length > 1 ? wordDoneStatus() : options.hideMistakes ? '' : describeMistakes(mistakesPerChar[0]);
    renderWordRow();
    const verdict = passedPerChar[index] && retriesPerChar[index] > 0 ? 'retried' : passedPerChar[index];
    quiz.showWritten(chars[index], options.script, options.rawInput !== false, drawingPerChar[index], verdict);
    // Practicing another character meanwhile: its grades come back, as
    // when the practice is written (Review's donePracticing).
    if (wasPracticing) {
      options.onPracticeDone?.();
    }
  }

  backButton.addEventListener('click', goBack);

  function setOutlineVisible(visible) {
    outlineVisible = visible;
    quiz.setOutlineVisible(visible);
    outlineButton.textContent = t(visible ? 'write.hideOutline' : 'study.outlineButton');
    // Writing from memory after tracing: this try doesn't count.
    if (visible && tracing?.phase === 'memory') {
      tracing.peeked = true;
    }
    if (visible && chars.length > 0 && !practicing) {
      peekedPerChar[position] = true;
      showArrows();
    }
  }

  // Sets up the writing area at a size that fits the screen.
  function buildWritingArea() {
    if (quiz) {
      quiz.destroy();
    }
    writingArea.replaceChildren();
    const size = chooseSize();
    document.documentElement.dataset.layout = wide ? 'wide' : 'narrow';
    const beside = arrowsBeside(size);
    writingArea.parentElement.classList.toggle('arrows-beside', beside);
    // The tone card's arrows follow the same rule (toneFlow.js, style.css).
    document.documentElement.dataset.arrows = beside ? 'beside' : 'over';
    writingArea.setAttribute('width', size);
    writingArea.setAttribute('height', size);
    // Lets the style sheet give the card face (see style.css) the same size.
    document.documentElement.style.setProperty('--area-size', `${size}px`);
    // Its text grows with it above a phone's size (style.css, .card-face).
    document.documentElement.style.setProperty('--face-zoom', String(Math.max(1, size / FACE_BASE)));
    // Where the screen is taller than the card needs, the meaning above it
    // may take more lines (meaningFit.js), and the card is moved down by a
    // third of the room still left over, so that it sits a little above the
    // middle (the owner, 2026-10-25; a third rather than half, 2026-10-26:
    // in the middle it felt low on the tablet). Fixed amounts, worked out here with the size: centering
    // by the style sheet moved the area whenever the grades came up, and
    // took the kind of card away from the corner. In two columns the meaning
    // is beside the area, and only a window too short for the column (a
    // phone held sideways) keeps it to one line.
    // On a big area the meaning grows with it, as the card's face does (the
    // owner, 2026-10-25: on the tablet it was a phone's size in a room for
    // more), and so does its room; not in two columns, whose side column
    // is 360px wide whatever the area.
    const meaningZoom = wide ? 1 : Math.max(1, size / FACE_BASE);
    document.documentElement.style.setProperty('--meaning-zoom', String(meaningZoom));
    const spare = Math.max(0, window.innerHeight - roomAboveBelow(size) - size);
    // (Not rounded: three lines must fill it exactly, or the card moves by a
    // fraction of a pixel when they do.)
    const extraMax = MEANING_EXTRA_MAX * meaningZoom;
    const extra = wide ? (window.innerHeight >= 640 ? extraMax : 0) : Math.min(spare, extraMax);
    document.documentElement.style.setProperty('--meaning-extra', `${extra}px`);
    document.documentElement.style.setProperty('--card-offset', `${wide ? 0 : Math.floor((spare - extra) / 3)}px`);
    drawGrid(writingArea, size);
    quiz = createQuiz(writingArea, size, quizHandlers);
    quiz.setOutlineVisible(outlineVisible);
  }

  async function showCurrentCharacter() {
    carriedMistakes = 0;
    quiz.setDemoStrokes(Boolean(options.demoStrokes || tracing?.phase === 'trace'));
    return quiz.showCharacter(chars[position], options.script, options.rawInput !== false);
  }

  // Called before the current character is started over: keeps the mistakes
  // made so far, and notes if the answer had already been seen. With
  // freshRestart (practice) the slate is wiped instead, so that a clean
  // attempt counts as one (a tester, 2026-10-16).
  function beforeRedo() {
    if (options.freshRestart) {
      if (carriedMistakes + currentMistakes > 0 || hintPerChar[position] || quiz.hintShownNow()) {
        retriesPerChar[position] = (retriesPerChar[position] || 0) + 1;
      }
      carriedMistakes = 0;
      peekedPerChar[position] = outlineVisible;
      hintPerChar[position] = false;
    } else if (charDone) {
      carriedMistakes = mistakesPerChar[position];
      peekedPerChar[position] = true;
    } else {
      carriedMistakes += currentMistakes;
    }
    charDone = false;
  }

  // The Next button, or a tap on the writing area once a character is done.
  function goOn() {
    if (!wordFinished()) {
      goTo(nextUnfinished());
    } else {
      options.onContinue?.();
    }
  }

  // A tap on a finished character's slot: overrules its verdict.
  function setVerdict(index, passed) {
    passedPerChar[index] = passed;
    renderWordRow();
    // Marked right while being traced, or waiting to be: not traced.
    const movedOn = tracing && passed ? untrace(index) : false;
    // The printed character under the writing is colored to match, if it is
    // the one on screen (while traced, once tracing ends: endTracing).
    if (index === position && !tracing && !movedOn) {
      quiz.showVerdict(passed);
    }
    if (wordFinished()) {
      options.onVerdictChange?.(wordResult());
    }
  }

  nextButton.addEventListener('click', goOn);

  // "pointerup" fires when a finger, stylus or mouse button is lifted. A plain
  // "click" listener would not work here: Hanzi Writer blocks the click that
  // browsers normally produce from a touch on the writing area.
  //
  // It listens on the writing area's row, which hears the event after the
  // writing area itself: a swipe up once the character is done is taken by
  // the quiz there and goes no further, so it is not also a tap (quiz.js).
  writingArea.parentElement.addEventListener('pointerup', (event) => {
    // While practicing a finished word, a tap never grades. Practicing a
    // character gone back to while the word is unfinished, it goes on to
    // the one still to be written, as Next does (the owner, 2026-10-21:
    // the tap had stopped working there, leaving only the arrow).
    if (writingArea.contains(event.target) && canGoOn() && taps.isFresh()) {
      goOn();
    }
  });

  // Whether a tap on the area (or Enter) goes on now: once the character is
  // written; while practicing a finished word, never, as a tap there never
  // grades.
  function canGoOn() {
    return charDone && (!practicing || !wordFinished());
  }

  // On a keyboard (the owner, 2026-10-26, with the Next button gone): Enter
  // or Space as a tap on the area, → as the › arrow on a written character
  // (never skipping one not yet written), ← as the ‹ arrow. Only while the
  // writing area is on screen, no pop-up is open, nothing is being typed and
  // no button has the focus (there Enter and Space press it).
  document.addEventListener('keydown', (event) => {
    if (chars.length === 0 || writingArea.parentElement.offsetParent === null) {
      return;
    }
    if (event.ctrlKey || event.altKey || event.metaKey || event.repeat || document.querySelector('dialog[open]')) {
      return;
    }
    if (event.target.closest?.('input, select, textarea, button, a, [contenteditable]')) {
      return;
    }
    if ((event.key === 'Enter' || event.key === ' ') && canGoOn()) {
      event.preventDefault(); // Space would scroll the page
      goOn();
    } else if (event.key === 'ArrowRight' && finishedPerChar[position] && canSkip()) {
      event.preventDefault();
      skipChar();
    } else if (event.key === 'ArrowLeft' && canGoBack()) {
      event.preventDefault();
      goBack();
    }
  });

  // The Clear button, or a swipe up on the writing area: the mistakes made
  // so far still count.
  function startOver() {
    if (options.practiceWhenDone && wordFinished()) {
      practicing = true;
    }
    if (!practicing) {
      beforeRedo();
    }
    quiz.restart();
  }

  restartButton.addEventListener('click', startOver);

  outlineButton.addEventListener('click', () => setOutlineVisible(!outlineVisible));

  animateButton.addEventListener('click', () => {
    if (!practicing) {
      beforeRedo();
      peekedPerChar[position] = true;
    }
    quiz.animate();
  });

  buildWritingArea();

  return {
    // Begins writing `text`. Returns false if none of its characters have
    // stroke data, in which case nothing changes, and null if start was
    // called again while its data loaded (the later word is written).
    //
    // newOptions:
    //   script:        'traditional' or 'simplified'; decides which printed
    //                  form of each character is used
    //   rawInput:     false to replace each correct stroke with the printed
    //                  one; otherwise your own strokes stay on screen
    //   continueLabel: text for the Next button once the word is finished, or
    //                  null to leave it hidden
    //   hideOutline:   true to switch the outline off first
    //   showOutline:   true to switch the outline on first
    //   demoStrokes:   true to show each stroke, over and over, until it is
    //                  written (the lesson for a new word, see lesson.js)
    //   showCharacters: true to show the characters still to be written in
    //                  their slots, faintly, instead of "·": for steps where
    //                  the character is on screen anyway (a lesson's tracing
    //                  and outline steps; UX review item 12, 2026-10-17)
    //   freshRestart:  true to forget the mistakes, hints and peeks of earlier
    //                  attempts when a character is started over (practice);
    //                  otherwise they still count
    //   hideStrokeCount: true to keep the stroke count ("3/7") out of sight,
    //                  since it is a hint (Review, unless a setting says so)
    //   hideMistakes:  true to keep the count of mistakes off the status
    //                  line (the setting "Show the number of mistakes";
    //                  tester 4, 2026-10-21, didn't like seeing it). A
    //                  character's verdict still shows in its box.
    //   judgeChar({ mistakes, strokes, hintShown, peeked }):
    //                  returns true if the character counts as passed. Leave
    //                  it out for no verdicts at all (Free practice).
    //   verdictButtons: true to show "✕ 姓 missed" and "✓ 姓 right" between
    //                  the characters of a word (see renderVerdictButtons;
    //                  Review)
    //   practiceWhenDone: true to let the character on screen be written
    //                  again once the word is finished, as practice that
    //                  changes nothing (see practicing; Review)
    //   onCharStart(): a character starts (or starts over)
    //   onPracticeStart(): practicing a written character begins (see
    //                  practiceAgain, goTo)
    //   onPracticeDone(): the character practiced once the word was finished
    //                  is written (Review brings back its grades)
    //   onPracticeEnd(): the arrows went from practicing back to the
    //                  character still being written
    //   onWordDone(result): the last character was finished. `result` has
    //                  mistakes, mistakesPerChar, passedPerChar,
    //                  suggestedPerChar, hintPerChar, orderPerChar,
    //                  skippedPerChar
    //   onVerdictChange(result): a verdict was overruled after the word was
    //                  finished
    //   onContinue():  Next was pressed, or the writing area tapped, after the
    //                  word was finished
    //   backToCard():  the ‹ arrow on the first character goes back to the
    //                  card before (Review, which keeps this one as it is;
    //                  see canGoBackACard)
    async start(text, newOptions) {
      // Array.from splits text into whole characters. (Plain text.split('')
      // would cut some rare characters in half.) Spaces are dropped.
      const typed = Array.from(text).filter((char) => char.trim() !== '');
      // Nothing of the word before shows while this one loads.
      quiz.blank();
      const asked = ++wordsAsked;

      // The outline is set now, before the stroke data has loaded: a tap on
      // "Hide outline" while it loads (a slow tablet) would otherwise be
      // undone once it has (a tester, 2026-10-16).
      if (newOptions.hideOutline) {
        setOutlineVisible(false);
      } else if (newOptions.showOutline) {
        setOutlineVisible(true);
      }

      // Find out which characters have stroke data, loading it at the same time.
      const data = await Promise.all(typed.map((char) => loadCharData(char, newOptions.script)));
      // Another word was asked for meanwhile (two cards came up close
      // together): that one is shown, and this one leaves everything alone.
      if (asked !== wordsAsked) {
        return null;
      }
      const usable = typed.filter((char, index) => data[index] !== null);
      // Punctuation (，。？) is never written: left out without a word.
      const skipped = typed.filter((char, index) => data[index] === null && !/\p{P}/u.test(char));

      if (usable.length === 0) {
        // Nothing to write (Free practice with 䶮): the word before's status
        // ("Write the first stroke") and slots go too, so nothing asks for
        // a stroke on the empty area. Review passes such a card over unseen.
        noteElement.textContent = skipped.length > 0 ? t('write.noStrokeDataAtAll', { chars: skipped.join(' ') }) : '';
        statusElement.textContent = '';
        strokeCountElement.textContent = '';
        wordRow.replaceChildren();
        return false;
      }
      noteElement.textContent =
        skipped.length > 0 ? t('write.noStrokeData', { chars: skipped.join(' ') }) : '';

      options = newOptions;
      practicing = false;
      tracing = null;
      charDone = false;
      verdictRow.hidden = true;
      // Tells the browser which regional font to use for the characters in
      // the slot row. Without it, a phone may show Japanese or mainland shapes.
      wordRow.lang = options.script === 'traditional' ? 'zh-Hant-TW' : 'zh-Hans-CN';
      chars = usable;
      position = 0;
      strokesPerChar = [];
      mistakesPerChar = [];
      hintPerChar = [];
      peekedPerChar = [];
      suggestedPerChar = [];
      passedPerChar = [];
      orderPerChar = [];
      skippedPerChar = [];
      finishedPerChar = [];
      retriesPerChar = [];
      drawingPerChar = [];
      await showCurrentCharacter();
      return true;
    },

    // Whether any character of `text` has stroke data in `script`, so that a
    // card can be passed over before it is shown (Review). The writing area
    // is emptied meanwhile, as start() does; the data loaded is kept, so
    // start() then has it at once.
    async canWrite(text, script) {
      quiz.blank();
      const typed = Array.from(text).filter((char) => char.trim() !== '');
      const data = await Promise.all(typed.map((char) => loadCharData(char, script)));
      return data.some((charData) => charData !== null);
    },

    // Each character written, with a copy of your strokes on it as it was
    // finished ({ char, picture }: an SVG element, see quiz.drawing;
    // undefined for one skipped): for looking back at the card once graded.
    // The characters are those with stroke data, as passedPerChar's are.
    drawings() {
      return chars.map((char, index) => ({ char, picture: drawingPerChar[index] }));
    },

    // Writes the character on screen again once the word is finished: as
    // practice that changes nothing where practiceWhenDone is set (see
    // practicing; Review), otherwise the same as Clear (a lesson's steps).
    practiceAgain() {
      if (wordFinished()) {
        startOver();
      }
    },

    // Traces characters of the finished word, one after another, over their
    // outline with each next stroke shown: as practice, which changes
    // nothing (a leech's missed characters, cardLeechHelp.js); then each once from
    // memory, again until written without the outline. Returns false if
    // the word isn't finished or there is nothing to trace.
    //   indexes: the positions of the characters, in order
    //   onChar(char, index): a character's tracing, or writing it from
    //                  memory, begins (index: its place
    //                  among the word's characters with stroke data)
    //   onCount(number, total): which of how many is traced, or written
    //                  from memory, now (changes when one is marked right
    //                  meanwhile)
    //   onPhase(phase): 'memory' once all are traced, before the first is
    //                  written from memory
    //   onDone(): all are traced, or stopTracing was called
    //   leaveOut:      characters not to trace (a Set): those the learner
    //                  said they know, in a word of several characters
    trace(indexes, { onChar, onCount, onPhase, onDone, leaveOut = null } = {}) {
      const queue = indexes.filter((index) => index >= 0 && index < chars.length && !leaveOut?.has(chars[index]));
      if (!wordFinished() || queue.length === 0) {
        return false;
      }
      tracing = {
        phase: 'trace',
        queue,
        toRecall: [...queue],
        number: 0,
        total: queue.length,
        peeked: false,
        again: false,
        onChar,
        onCount,
        onPhase,
        onDone,
      };
      traceNext();
      return true;
    },

    // 'trace' or 'memory' while tracing (trace()), else null.
    tracingPhase: () => tracing?.phase ?? null,

    // Shows or hides the outline ("Show outline" while writing from memory
    // after tracing); true if it is shown now.
    toggleOutline() {
      setOutlineVisible(!outlineVisible);
      return outlineVisible;
    },

    // Ends tracing before every character is traced ("Skip tracing").
    stopTracing: endTracing,

    // The character being traced was written right after all ("I wrote 大
    // right"): its verdict overruled, as by a tap on its box (setVerdict).
    markTracedRight() {
      if (tracing && !charDone) {
        setVerdict(position, true);
      }
    },

    // The character being traced, or null.
    tracedChar: () => (tracing ? chars[position] : null),

    // Stops tracing `char`, on screen or waiting, without changing its
    // verdict ("I know 大: don't trace it again", cardLeechHelp.js): the next
    // character, or the end.
    skipChar(char) {
      if (!tracing) {
        return;
      }
      for (const index of tracing.queue.filter((waiting) => chars[waiting] === char)) {
        untrace(index);
      }
      if (chars[position] === char) {
        untrace(position);
      }
    },

    // Forgets tracing without touching the writing area or telling Review:
    // the card was graded meanwhile, or another came up.
    dropTracing() {
      if (tracing) {
        tracing = null;
        quiz.setDemoStrokes(Boolean(options.demoStrokes));
        setOutlineVisible(false);
      }
    },

    // Whether characters are being traced (trace).
    isTracing: () => tracing !== null,

    // Rebuilds the writing area at a size that fits the screen now, and starts
    // the current character over. Used after the screen is rotated.
    rebuild() {
      buildWritingArea();
      if (chars.length > 0) {
        showCurrentCharacter();
      }
    },
  };
}
