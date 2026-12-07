// The measure words (量詞) used with a word: 本 and 冊 for 書 "book".
//
// They come from data/measure-words/measure-words.tsv, built from CC-CEDICT
// and Wiktionary by scripts/build-measure-words.js (its README says how).
// One line a word: traditional, pinyin (as in word IDs), the measure words
// written as CC-CEDICT writes them (本[ben3],冊|册[ce4]), and the sources.
// Neither source says which measure words Taiwan or the mainland prefers.

// The file's text → word ID → its measure words, each
// { traditional, simplified, pinyin } (pinyin with tone numbers, '' where
// the sources give none).
export function readMeasureWords(text) {
  const table = new Map();
  for (const line of text.split('\n')) {
    if (line === '' || line.startsWith('#')) {
      continue;
    }
    const [traditional, pinyin, written] = line.split('\t');
    if (!written) {
      continue;
    }
    const words = [...written.matchAll(/([^,|[\]]+)(?:\|([^,|[\]]+))?\[([^\]]*)\]/g)].map(
      ([, trad, simp, reading]) => ({ traditional: trad, simplified: simp ?? trad, pinyin: reading }),
    );
    table.set(`${traditional}|${pinyin}`, words);
  }
  return table;
}

// The measure words of one of the learner's words, or of a dictionary entry
// (anything with the word's ID), most common first as the sources order
// them; [] for a word with none known.
export function measureWordsOf(table, word) {
  return table.get(word.id) ?? [];
}
