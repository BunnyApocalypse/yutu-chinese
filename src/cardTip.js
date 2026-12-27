// A word's learning tip on the face of a card: at a new word's first look in
// a lesson, and under the answer of a meaning or pinyin card (review.js,
// lesson.js, recallCard.js). Asked for by the owner on 2026-10-14, who feared learners
// would take a long time to find the tips on the word's page. It shows the
// start of the tip and the example sentence, with "About this word",
// which opens the word's page.

import { t } from './text.js';
import { withSentenceListen } from './sentenceListen.js';

function paragraph(className, text) {
  const element = document.createElement('p');
  element.className = className;
  element.textContent = text;
  return element;
}

// note:   the word's note (see noteFor in notes.js)
// script: 'traditional' or 'simplified', the script the card is shown in
// onMore(): opens the word's page
// tappableText(element, text, script): fills the element with the note, its
//         Chinese words to be tapped for their reading and meaning (wordPage.js)
// settings: the app's settings ({ sound, volume }), for the sentence's
//         loudspeaker (sentenceListen.js)
//
// Returns the element to put on the card's face.
export function cardTip(note, script, onMore, tappableText, settings) {
  const tip = document.createElement('div');
  tip.className = 'face-tip';
  // A plain word's note may be empty, leaving only the example sentence.
  if (note.note[script]) {
    const text = paragraph('face-tip-text', '');
    tappableText(text, note.note[script], script);
    tip.append(text);
  }
  if (note.example) {
    // Its words can be tapped for their reading and meaning, as the note's
    // can (the owner, 2026-12-06); marked with the script's lang meanwhile.
    const sentence = paragraph('face-tip-sentence', '');
    tappableText(sentence, note.example[script], script);
    tip.append(withSentenceListen(sentence, note.example.simplified, settings), paragraph('face-tip-english', note.example.english));
  }
  const more = document.createElement('button');
  more.type = 'button';
  more.className = 'link-button face-tip-more';
  more.textContent = t('tip.aboutThisWord');
  // A tap on the card's face reveals or moves on; a tap on this must not.
  more.addEventListener('pointerup', (event) => event.stopPropagation());
  more.addEventListener('click', (event) => {
    event.stopPropagation();
    onMore();
  });
  tip.append(more);
  return tip;
}
