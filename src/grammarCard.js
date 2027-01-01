// A sentence of a grammar pattern to answer: build it from its pieces, or
// choose the word for its gap; then the answer, and why. Used by Learn's
// "Try it" (grammarLesson.js), by Review (review.js) and by the practice on a
// pattern's page (grammarPage.js). See docs/grammar.md.

import { inScript, isRightOrder, markedPieces, mixedPieces, plain } from './grammar.js';
import { langFor, fillMixed } from './lang.js';
import { withSentenceListen } from './sentenceListen.js';
import { t } from './text.js';

const GAP = '__';

export function paragraph(className, text = '') {
  const element = document.createElement('p');
  element.className = className;
  element.textContent = text;
  return element;
}

// `tappable`, here and below: optional, tappableText in wordPage.js, for the
// Chinese words to be tapped for the popup with their reading and meaning.

// That one for the texts of a pattern, whose own words are read as its page
// says: 得 "de", not dé.
export const tappableFor = (pattern, tappableText) => (element, text, script, more) => tappableText(element, text, script, { words: pattern.words, ...more });

// English with Chinese in it, the Chinese marked for screen readers.
export function mixedParagraph(className, text, script, tappable = fillMixed) {
  const element = document.createElement('p');
  element.className = className;
  tappable(element, inScript(text, script), script);
  return element;
}

// Colors the pattern's own words in `element`, which holds the sentence
// `text` without its asterisks. Done on what is there, since a word to tap
// and the pattern's own need not be the same: in 看*到* only half of the word
// is colored.
function colorKeys(element, text) {
  const pieces = markedPieces(text);
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) {
    nodes.push(walker.currentNode);
  }
  let piece = pieces.shift();
  let left = piece?.text.length ?? 0; // of this piece, still to come
  for (const node of nodes) {
    let rest = node;
    while (rest && piece) {
      const length = Math.min(left, rest.length);
      const after = length < rest.length ? rest.splitText(length) : null;
      if (piece.key) {
        const word = document.createElement('span');
        word.className = 'pattern-key';
        rest.replaceWith(word);
        word.append(rest);
      }
      left -= length;
      if (left === 0) {
        piece = pieces.shift();
        left = piece?.text.length ?? 0;
      }
      rest = after;
    }
  }
}

// A Chinese sentence, the pattern's own words (between asterisks) in color.
// pinyin: the sentence's, if it is known, for the readings in the popup.
export function markedSentence(className, text, script, tappable = null, pinyin = null) {
  const element = paragraph(className);
  element.lang = langFor(script);
  // In a part of its own: a ✕ or ✓ may be put before it.
  const words = document.createElement('span');
  words.textContent = plain(text);
  element.append(words);
  // Filled anew once the dictionary is there, and so colored again.
  tappable?.(words, plain(text), script, { pinyin }).then((anew) => anew && colorKeys(words, text));
  colorKeys(words, text);
  return element;
}

// The same after a ✕ or ✓, which a screen reader is told in words.
export function signedSentence(right, text, script, tappable = null, pinyin = null) {
  const element = markedSentence(`pattern-zh ${right ? 'yes' : 'no'}`, text, script, tappable, pinyin);
  const sign = document.createElement('span');
  sign.className = 'pattern-sign';
  sign.setAttribute('role', 'img');
  sign.setAttribute('aria-label', t(right ? 'grammar.right' : 'grammar.wrong'));
  sign.lang = document.documentElement.lang;
  sign.textContent = right ? '✓' : '✕';
  element.prepend(sign, ' ');
  return element;
}

// "AI" after the English of a sentence that an AI model wrote; the others
// are by speakers of Chinese.
export function englishLine(className, sentence) {
  const line = paragraph(className, sentence.english);
  if (sentence.source === 'AI') {
    const mark = document.createElement('span');
    mark.className = 'sentence-ai';
    mark.textContent = 'AI';
    mark.title = t('grammar.sentenceByAi');
    line.append(' ', mark);
  }
  return line;
}

// "房子 fángzi house · 輕 qīng light": the words harder than the page's level
// that the learner doesn't know, or nothing.
export function glossLine(glosses, script) {
  if (glosses.length === 0) {
    return [];
  }
  const line = paragraph('pattern-glosses');
  glosses.forEach((gloss, index) => {
    const word = document.createElement('span');
    word.lang = langFor(script);
    word.className = 'gloss-word';
    word.textContent = gloss[script];
    line.append(index > 0 ? ' · ' : '', word, ` ${gloss.pinyin} ${gloss.meaning}`);
  });
  return [line];
}

export function makeButton(className, text, onClick) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.textContent = text;
  button.addEventListener('click', onClick);
  return button;
}

// The sentence to answer: { face, buttons }, the elements for the card and
// for the row under it (one "Check", or a button for each word to choose
// from). onAnswer({ right, given }) is called once; given: the sentence as
// the learner has it.
export function askSentence(card, script, glosses, onAnswer) {
  const english = englishLine('pattern-card-english', card);
  let answered = false;
  const answer = (right, given) => {
    if (!answered) {
      answered = true;
      onAnswer({ right, given });
    }
  };

  if (card.kind === 'choose') {
    const gapped = paragraph('pattern-card-zh', card.gapped[script].replace(GAP, '＿＿'));
    gapped.lang = langFor(script);
    // In the order of the alphabet, as it were, so that the place of the
    // right one says nothing and a pair always looks the same.
    const choices = [card.answer, ...card.others].map((choice) => choice[script]).sort();
    const buttons = choices.map((choice) => {
      const button = makeButton('pattern-choice', choice, () => answer(choice === card.answer[script], card.gapped[script].replace(GAP, `*${choice}*`)));
      button.lang = langFor(script);
      return button;
    });
    return { face: [english, gapped, ...glossLine(glosses, script)], buttons };
  }

  // Building it: a tap on a piece puts it at the end of the line, a tap on
  // one in the line puts it back.
  const line = document.createElement('div');
  line.className = 'sentence-line';
  line.setAttribute('role', 'group');
  line.setAttribute('aria-label', t('grammar.yourSentence'));
  const pool = document.createElement('div');
  pool.className = 'sentence-pool';
  pool.setAttribute('role', 'group');
  pool.setAttribute('aria-label', t('grammar.pieces'));
  for (const place of [line, pool]) {
    place.lang = langFor(script);
  }
  const pieces = card.pieces[script];
  const placed = card.firstGiven ? [pieces[0]] : [];
  if (card.firstGiven) {
    const first = document.createElement('span');
    first.className = 'sentence-piece given';
    first.textContent = pieces[0];
    line.append(first);
  }
  const inLine = []; // the buttons in the line, in order
  const texts = () => [...placed, ...inLine.map((button) => button.textContent)];
  const check = makeButton('primary', t('grammar.check'), () => {
    const end = card[script].match(/[。？！]?”?$/u)[0];
    answer(isRightOrder(card, script, texts()), `${texts().join('')}${end}`);
  });
  // Enough pieces, or one more where one is not needed.
  const showCheck = () => {
    check.disabled = texts().length < pieces.length;
  };
  for (const { text } of mixedPieces(card, script)) {
    // Its place in the pool stays, empty, while it is in the line.
    const place = document.createElement('span');
    place.className = 'sentence-place';
    const piece = makeButton('sentence-piece', text, () => {
      const at = inLine.indexOf(piece);
      if (at < 0) {
        // (Its place keeps the piece's width.)
        place.style.width = `${piece.offsetWidth}px`;
        inLine.push(piece);
        line.append(piece);
      } else {
        inLine.splice(at, 1);
        place.append(piece);
        place.style.width = '';
      }
      piece.focus();
      showCheck();
    });
    place.append(piece);
    pool.append(place);
  }
  showCheck();
  const hint = card.extra ? [paragraph('hint', t('grammar.onePieceMore'))] : [];
  return { face: [english, line, pool, ...hint, ...glossLine(glosses, script)], buttons: [check] };
}

// What the card shows once answered: the learner's sentence if it was wrong,
// or right in another order; the sentence, how it is read, and why.
export function answerParts(card, script, glosses, { right, given }, settings, tappable) {
  const bare = (text) => text.replace(/[*，]/g, '');
  const ownOrder = right && card.kind === 'build' && !given.startsWith(card.pieces[script].join(''));
  const sentence = withSentenceListen(signedSentence(true, card[script], script, tappable, card.pinyin), bare(card.simplified), settings);
  return [
    englishLine('pattern-card-english', card),
    ...(right ? [] : [signedSentence(false, given, script, tappable)]),
    ...(ownOrder ? [signedSentence(true, given, script, tappable), paragraph('hint', t('grammar.alsoRight'))] : []),
    sentence,
    paragraph('pattern-card-pinyin', card.pinyin),
    mixedParagraph('pattern-rule', card.rule, script, tappable),
    ...glossLine(glosses, script),
  ];
}
