// Meaning and pinyin cards: you see the word, recall its meaning or its
// reading, tap to see the answer, and grade yourself.

import { describeReading } from './tones.js';
import { fillReading } from './lang.js';
import { faceArrow, BACK } from './faceArrow.js';
import { t } from './text.js';
import { freshTaps } from './freshTap.js';
import { clozePieces } from './sentences.js';

const HINTS = {
  meaning: 'recall.tapMeaning',
  pinyin: 'recall.tapReading',
};

function paragraph(className, text) {
  const element = document.createElement('p');
  element.className = className;
  element.textContent = text;
  return element;
}

// A paragraph with a reading in it, its zhuyin marked as Chinese (lang.js).
function readingParagraph(className, text) {
  const element = paragraph(className, '');
  fillReading(element, text);
  return element;
}

// cardFace: the element that shows the card (see index.html)
//
// Returns { start, stop, pause, resume }.
export function createRecallCard(cardFace) {
  // What the card on screen needs; null when this kind of card isn't showing.
  let current = null;
  let revealed = false;
  // The card set aside by pause() (see toneFlow.js), brought back by resume().
  let held = null;
  // The tap that showed the answer is not also the tap that moves on
  // (freshTap.js).
  const taps = freshTaps(cardFace);

  // Shows the answer under the word.
  function showAnswer() {
    const { word, reading } = current;
    const described = describeReading(reading);
    const pinyin = [readingParagraph('face-pinyin', described.main)];
    if (described.other) {
      pinyin.push(readingParagraph('face-hint', described.other));
    }
    const meaning = paragraph('face-meaning', word.definition);
    // Always the word, its pinyin, its meaning, as on the word's page and
    // the other cards (tester 4, 2026-10-21; the owner, 2026-10-22). Until
    // then the thing asked for came first.
    cardFace.replaceChildren(cardFace.firstElementChild, ...pinyin, meaning);
    current.onAnswerShown?.();
  }

  function reveal() {
    revealed = true;
    taps.mark();
    showAnswer();
    current.onReveal();
  }

  // "pointerup" fires when a finger, stylus or mouse button is lifted.
  cardFace.addEventListener('pointerup', () => {
    if (!current) {
      return;
    }
    if (!revealed) {
      reveal();
    } else if (taps.isFresh()) {
      current.onContinue();
    }
  });

  // On a keyboard, as on a writing or tone card (wordFlow.js, toneFlow.js):
  // Enter or Space as a tap on the card, first showing the answer, then
  // moving on. Without it a keyboard had no way to see the answer, and so
  // never reached the grades (run-through pass 7, 2026-12-20). Only while
  // the card is on screen, no pop-up is open, nothing is being typed and no
  // button has the focus (there Enter and Space press it).
  document.addEventListener('keydown', (event) => {
    if (!current || cardFace.hidden || cardFace.offsetParent === null) {
      return;
    }
    if (event.key !== 'Enter' && event.key !== ' ') {
      return;
    }
    if (event.ctrlKey || event.altKey || event.metaKey || event.repeat || document.querySelector('dialog[open]')) {
      return;
    }
    if (event.target.closest?.('input, select, textarea, button, a, [contenteditable]')) {
      return;
    }
    event.preventDefault(); // Space would scroll the page
    if (!revealed) {
      reveal();
    } else {
      current.onContinue();
    }
  });

  return {
    // Shows a card.
    //
    // options:
    //   word:    the word record
    //   script:  'traditional' or 'simplified'
    //   ask:     'meaning' or 'pinyin'
    //   reading: which reading to show (from readingsFor in tones.js)
    //   showReading: true to show the reading under the word before the
    //            answer (a meaning card for a word whose characters have
    //            another reading among the learner's words)
    //   onReveal():   the answer was shown
    //   onContinue(): the card was tapped again after the answer was shown
    //   onAnswerShown(): optional; the answer was put on the face (each time,
    //                 also after update()), so more can be added under it
    //   backToCard(): optional; a ‹ arrow on the face, until the answer is
    //                 shown, goes back to the card before (Review). Showing
    //                 the answer refills the face, which takes it away.
    start(options) {
      current = options;
      held = null;
      revealed = false;
      const text = options.word[options.script];
      // A sentence is shown smaller than a word, so that it fits.
      const wordElement = paragraph(Array.from(text).length > 6 ? 'face-word long' : 'face-word', text);
      // A sentence's reading card underlines the word it is for, from the
      // start (the owner, 2026-12-08: which word a sentence came from was
      // not plain). It stays when the answer is shown (showAnswer keeps
      // this element).
      const pieces = clozePieces(options.word, options.script);
      if (pieces) {
        wordElement.replaceChildren(...pieces.map((piece) => {
          if (!piece.cloze) {
            return piece.text;
          }
          const span = document.createElement('span');
          span.className = 'face-cloze';
          span.textContent = piece.text;
          return span;
        }));
      }
      // Tells the browser which regional font to use for the characters.
      wordElement.lang = options.script === 'traditional' ? 'zh-Hant-TW' : 'zh-Hans-CN';
      const reading = options.showReading ? [readingParagraph('face-pinyin', describeReading(options.reading).main)] : [];
      cardFace.replaceChildren(wordElement, ...reading, paragraph('face-hint', t(HINTS[options.ask])));
      if (options.backToCard) {
        const back = faceArrow('recall-back-button', t('write.backToCard'), BACK);
        back.addEventListener('click', () => options.backToCard());
        cardFace.append(back);
      }
    },

    // The word's meaning was corrected while its card is showing.
    update(word) {
      if (current) {
        current.word = word;
        if (revealed) {
          showAnswer();
        }
      }
    },

    stop() {
      current = null;
    },

    // Sets the card on screen aside while its face shows something else
    // (Review going back to the card before), and brings it back.
    pause() {
      held = current;
      current = null;
    },

    resume() {
      if (held) {
        current = held;
        held = null;
        taps.mark();
      }
    },
  };
}
