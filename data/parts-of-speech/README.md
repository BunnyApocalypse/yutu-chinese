# Parts of speech

`parts-of-speech.tsv` says whether a word is a noun, a verb and so on. It is built by `scripts/build-parts-of-speech.js` from three sources, the first that has the word deciding:

1. the **HSK 3.0** list, the `POS` column of [ivankra/hsk30](https://github.com/ivankra/hsk30)'s `hsk30-expanded.csv` (`data/wordlists/hsk/README.md`);
2. the **TOCFL** list, the 詞類 column of the committee's spreadsheet (`data/wordlists/tocfl/README.md`);
3. [**Wiktionary**](https://en.wiktionary.org), as extracted by [wiktextract](https://github.com/tatuylonen/wiktextract) and published on [kaikki.org](https://kaikki.org/dictionary/Chinese/): the heading an entry stands under. Entries with only obsolete, rare or non-Mandarin meanings, phrases and proverbs are left out.

## The file

One word per line, tabs between the columns: traditional, pinyin (together the word's ID, `影響|ying3xiang3`), parts of speech, source.

- **Parts of speech** are letters, listed in `KINDS` in `src/partsOfSpeech.js`: `n` noun, `v` verb, `a` adjective, `d` adverb and so on, in the source's order, three at most. `vn` is a verb and a noun. They are the word's as a whole: the sources don't say which meaning is which.
- **Source:** `h` HSK, `t` TOCFL, `w` Wiktionary.
- Readings are matched: 好 hǎo is an adjective, 好 hào a verb.
- The TOCFL's state verbs (Vs: 高興) are adjectives here, as in the HSK list; those with an object (Vst: 喜歡) are verbs. 為什麼 and 害怕, which it marks Vs, are put right by hand (`BY_HAND` in the script).
- **A word with a measure word** (`data/measure-words/measure-words.tsv`) is also a noun if any of the three sources calls it one, whichever source decides: the HSK list has 支持 as a verb only, but 一個支持 is said. 39 words (解釋, 研究, 畫, 被 the quilt). A measure word alone is not enough: 打架 takes 場 and stays a verb.

**Built 2026-12-31:** 62,669 words (9,682 HSK, 1,863 TOCFL, 51,124 Wiktionary): 10,576 of the HSK 3.0 list's 11,041, 7,427 of the TOCFL's 7,433. Without one are mostly phrases (請進, 怎麼辦). Not checked by a person.

## License

Wiktionary's text is under the [Creative Commons Attribution-ShareAlike 4.0 International License](https://creativecommons.org/licenses/by-sa/4.0/) (and the GNU Free Documentation License); so is this file, which is adapted from it, not under the GPL that covers the app's code. ivankra/hsk30 is under the MIT License (its notice is in `data/wordlists/hsk/README.md`). The TOCFL list states no license; the owner decided to use this column too, as the list itself (2026-12-24). Credit: ivankra/hsk30, the Steering Committee for the TOCFL, and the contributors of Wiktionary.

## Updating

After rebuilding the dictionary, the word lists or the measure words, run `node scripts/build-parts-of-speech.js` (its sources in `local/`: `local/README.md`), then `npm test`.
