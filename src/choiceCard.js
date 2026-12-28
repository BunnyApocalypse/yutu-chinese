// What a card asking for one of two similar words (就 or 才) is drawn with:
// a sentence with a gap and a button for each word; then the answer, its
// rule, and the sentence that says the opposite. Used by Review (review.js)
// and by a pattern's own practice (grammarPage.js). See docs/grammar.md.

import { markedPieces, withGap } from './grammar.js';
import { langFor, fillMixed } from './lang.js';

function paragraph(className, text = '') {
  const element = document.createElement('p');
  element.className = className;
  element.textContent = text;
  return element;
}

// A Chinese sentence, the pattern's own words (between asterisks) in color.
export function markedSentence(className, text, script) {
  const element = paragraph(className);
  element.lang = langFor(script);
  element.append(
    ...markedPieces(text).map((piece) => {
      if (!piece.key) {
        return piece.text;
      }
      const word = document.createElement('span');
      word.className = 'pattern-key';
      word.textContent = piece.text;
      return word;
    }),
  );
  return element;
}

// question: { example, answer, rule, compare, choices } (questionFor in
// grammar.js). Returns the elements to show before it is answered, and after.
export function questionParts({ example }, script) {
  const gapped = paragraph('pattern-card-zh', withGap(example[script]));
  gapped.lang = langFor(script);
  return [paragraph('pattern-card-english', example.english), gapped];
}

export function answerParts({ example, rule, compare }, script) {
  const ruleLine = paragraph('pattern-rule');
  fillMixed(ruleLine, rule, script);
  return [
    paragraph('pattern-card-english', example.english),
    markedSentence('pattern-card-zh', example[script], script),
    paragraph('pattern-card-pinyin', example.pinyin),
    ruleLine,
    ...(compare ? [markedSentence('pattern-compare', compare[script], script), paragraph('hint', compare.english)] : []),
  ];
}

// The buttons to choose from. onChoose(choice, right) is called for the
// first tap only, after the buttons show which was right.
export function choiceButtons({ choices, answer }, script, onChoose) {
  let answered = false;
  const buttons = choices.map((choice) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'pattern-choice';
    button.lang = langFor(script);
    button.textContent = choice;
    button.addEventListener('click', () => {
      if (answered) {
        return;
      }
      answered = true;
      buttons.forEach((each, index) => {
        const right = choices[index] === answer;
        const shown = right || each === button;
        each.classList.add('verdict', right ? 'passed' : 'missed');
        each.setAttribute('aria-pressed', String(shown));
        if (shown) {
          each.textContent = `${right ? '✓' : '✕'} ${choices[index]}`;
        }
      });
      onChoose(choice, choice === answer);
    });
    return button;
  });
  return buttons;
}
