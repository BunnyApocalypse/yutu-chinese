# Measure words

`measure-words.tsv` lists the measure words (量詞, also called classifiers) used with a word: 本 and 冊 for 書 "book", 隻 and 條 for 狗 "dog". It is built by `scripts/build-measure-words.js` from two sources:

- [CC-CEDICT](https://cc-cedict.org/wiki/), the dictionary the app already uses (`data/cedict/`), whose entries end with notes such as `CL:本[ben3],冊|册[ce4]`;
- [Wiktionary](https://en.wiktionary.org), as extracted by [wiktextract](https://github.com/tatuylonen/wiktextract) and published on [kaikki.org](https://kaikki.org/dictionary/Chinese/), whose meanings end with "(Classifier: 本 m c; 冊／册 m)". Only measure words marked for Mandarin (`m`), or not marked for any one Chinese language, are kept, and only those of the first meaning that has any (蘋果 "apple" has 個 and 顆, not the 部 of "Apple phone").

The first line says which release of each it came from.

## The file

One word per line, tabs between the columns: traditional, pinyin, measure words, sources.

- **Traditional and pinyin** are those of the word's entry in `data/cedict/dictionary.tsv`, so together they make the word's ID (`書|shu1`). A Wiktionary entry is matched to the dictionary's reading by its Mandarin pinyin (行 háng's measure words are not 行 xíng's). Of several readings that match, only the one Wiktionary lists first is taken: 東西 "thing" is dōngxi or dōngxī, and dōngxī is also 東西 "east and west". A word with one reading only is also matched without tones or capitals (CC-CEDICT's 聖經 Sheng4jing1, 檳榔 bing1lang5).
- **Measure words** are written as CC-CEDICT writes them: traditional and simplified with a bar where they differ, the reading in brackets: `本[ben3],冊|册[ce4]`. Wiktionary's come first, in its order, then any only CC-CEDICT has. A measure word's reading comes from CC-CEDICT's notes (the one most often given: 只 zhī), else from the dictionary's entry calling it a classifier, else its only reading; a handful have none (empty brackets).
- **Sources:** `c` CC-CEDICT, `w` Wiktionary, `cw` both.

Neither source says which measure words Taiwan or the mainland prefers.

**Built 2026-12-07:** 2,970 words (548 from both sources, 700 from CC-CEDICT only, 1,722 from Wiktionary only). CC-CEDICT has measure words for about 1,550 entries only, fewer each year (老師 had 個 and 位 in February 2024 and has none now). About half the nouns of the HSK 3.0 levels 1 to 3 and the TOCFL's lower levels have measure words here.

## License

CC-CEDICT and Wiktionary are both licensed under the [Creative Commons Attribution-ShareAlike 4.0 International License](https://creativecommons.org/licenses/by-sa/4.0/) (Wiktionary's text also under the GNU Free Documentation License). This file is adapted from them and is under CC BY-SA 4.0, not under the GPL that covers the app's code. Credit: CC-CEDICT, and the contributors of Wiktionary.

## Updating

Download both sources into `local/measure-words/` (the commands are in `local/README.md`), then run `node scripts/build-measure-words.js` and `npm test`, which checks that every word in the file is in the dictionary. After rebuilding `data/cedict/dictionary.tsv`, rebuild this file too.
