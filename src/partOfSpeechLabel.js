// The part-of-speech label, "verb  noun" in tinted ovals, beside a word's
// meaning (the owner chose it from pictures, 2026-12-24, style B of
// local/drafts/parts-of-speech/): above a card, on a meaning card's answer
// and on the word page. Only the label is tinted, never the characters or
// the pinyin, whose colors would be taken for tones.

import { t } from './text.js';
import { partsOfSpeechIn } from './partsOfSpeech.js';
// "?url" makes Vite hand us the file's address instead of its contents, so
// it stays a separate file (1.4 MB), saved offline with the rest.
import partsOfSpeechUrl from '../data/parts-of-speech/parts-of-speech.tsv?url';

// Written out, so that a text no longer used is found (tests/text.test.js).
const NAMES = {
  noun: 'pos.noun',
  verb: 'pos.verb',
  adjective: 'pos.adjective',
  adverb: 'pos.adverb',
  measureWord: 'pos.measureWord',
  number: 'pos.number',
  pronoun: 'pos.pronoun',
  determiner: 'pos.determiner',
  conjunction: 'pos.conjunction',
  preposition: 'pos.preposition',
  particle: 'pos.particle',
  interjection: 'pos.interjection',
  prefix: 'pos.prefix',
  suffix: 'pos.suffix',
};

let text = null; // the file, once it is there
let loading = null;

// Fetches the file once. Without it (tried again next time) words have no label.
export function loadPartsOfSpeech() {
  loading =
    loading ||
    fetch(partsOfSpeechUrl)
      .then((response) => (response.ok ? response.text() : Promise.reject(new Error(String(response.status)))))
      .then((loaded) => {
        text = loaded;
      })
      .catch(() => {
        loading = null;
      });
  return loading;
}

// Whether the file is there, so that a label can be made at once.
export const partsOfSpeechLoaded = () => text !== null;

// The label of the word with this ID, or null: none known, or the file isn't
// there yet.
export function partOfSpeechLabel(id) {
  const kinds = text === null ? [] : partsOfSpeechIn(text, id);
  if (kinds.length === 0) {
    return null;
  }
  const label = document.createElement('span');
  label.className = 'pos-label';
  for (const kind of kinds) {
    const part = document.createElement('span');
    part.className = 'pos';
    part.dataset.kind = kind;
    // The name is drawn by the style sheet (content: attr(data-name)) and
    // said to a screen reader as a picture's would be, so that it is not
    // part of the meaning's text, which is shown again in the panel of a
    // cut-off meaning (clamp.js).
    part.dataset.name = t(NAMES[kind]);
    part.setAttribute('role', 'img');
    part.setAttribute('aria-label', part.dataset.name);
    label.append(part);
  }
  return label;
}
