// What part of speech a word is (noun, verb …): the owner's idea,
// 2026-12-24. Read from data/parts-of-speech/parts-of-speech.tsv, built from
// the HSK and TOCFL lists and Wiktionary by scripts/build-parts-of-speech.js
// (its README says how). The label drawn from it: partOfSpeechLabel.js.

// The file's letters. The names are the keys of their texts ("pos.noun") and
// of their colors in style.css.
export const KINDS = {
  n: 'noun',
  v: 'verb',
  a: 'adjective',
  d: 'adverb',
  m: 'measureWord',
  u: 'number',
  r: 'pronoun',
  t: 'determiner',
  c: 'conjunction',
  p: 'preposition',
  l: 'particle',
  i: 'interjection',
  b: 'prefix',
  s: 'suffix',
};

// The parts of speech of the word with this ID (<traditional>|<pinyin>), the
// most usual first: ['verb', 'noun'] for 影響; [] for a word not in the file
// (a sentence and a radical never are).
//
// text: the whole file. It is searched as it is rather than made into a
// table first: tens of thousands of lines take a tablet a moment to take
// apart, and a card needs only one of them.
export function partsOfSpeechIn(text, id) {
  const start = `\n${id.replace('|', '\t')}\t`;
  const at = text.indexOf(start);
  if (at < 0) {
    return [];
  }
  const from = at + start.length;
  return [...text.slice(from, text.indexOf('\t', from))].map((letter) => KINDS[letter]).filter(Boolean);
}
